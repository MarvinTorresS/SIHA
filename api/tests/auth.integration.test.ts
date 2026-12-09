import { describe, it, expect, beforeAll, afterAll } from "vitest";
import express from "express";
import request from "supertest";
import jwt from "jsonwebtoken";
import bcrypt from "bcrypt";
import { createApp } from "../src/app";
import { prisma } from "../src/db";
import { requireAuth, requirePermission } from "../src/middleware/requireAuth";
import { borrarCuentaDePrueba, crearEstudianteDePrueba } from "./helpers/usuarios";

/**
 * Autenticación desde V12: cuentas en `usuario` (+ perfil `estudiante`),
 * login por identificación y JWT con idUsuario + rol.
 * Contra la BD real (horarios-db); cada prueba limpia lo que crea.
 */

const app = createApp();

// Cédula ficticia con formato válido (9 dígitos, no empieza en 0).
const CEDULA = "999999991";
const CORREO = "test-auth-registro@test.una.ac.cr";
const PASSWORD = "clave-segura-123";

describe("POST /api/auth/registro", () => {
  // Antes y después: una corrida interrumpida no debe romper la siguiente.
  beforeAll(async () => {
    await borrarCuentaDePrueba(CEDULA);
  });
  afterAll(async () => {
    await borrarCuentaDePrueba(CEDULA);
  });

  it("crea usuario (rol estudiante) + perfil, normalizando la cédula", async () => {
    const res = await request(app).post("/api/auth/registro").send({
      identificacion: "9-9999-9991", // con guiones, como la escribe la gente
      nombre: "Prueba Registro",
      correo: CORREO,
      password: PASSWORD,
      carreraSigla: "isi",
    });

    expect(res.status).toBe(201);
    expect(res.body.token).toBeTypeOf("string");
    expect(res.body.usuario).toMatchObject({ identificacion: CEDULA, rol: "estudiante" });
    expect(res.body.estudiante).toMatchObject({ carnet: CEDULA, carrera: { sigla: "isi" } });

    const usuario = await prisma.usuario.findUniqueOrThrow({
      where: { identificacion: CEDULA },
      include: { estudiante: true },
    });
    expect(usuario.tipo_identificacion).toBe("cedula");
    expect(usuario.estudiante?.carnet).toBe(CEDULA);
    // La contraseña vive en usuario; el perfil ya no la guarda.
    expect(usuario.estudiante?.password_hash).toBeNull();
  });

  it("responde 409 si la identificación ya existe", async () => {
    const res = await request(app).post("/api/auth/registro").send({
      identificacion: CEDULA,
      nombre: "Duplicado",
      correo: "otro-correo@test.una.ac.cr",
      password: PASSWORD,
      carreraSigla: "isi",
    });
    expect(res.status).toBe(409);
  });

  it("responde 400 si la identificación no es cédula ni DIMEX", async () => {
    const res = await request(app).post("/api/auth/registro").send({
      identificacion: "60495098", // 8 dígitos
      nombre: "Formato inválido",
      correo: "formato-invalido@test.una.ac.cr",
      password: PASSWORD,
      carreraSigla: "isi",
    });
    expect(res.status).toBe(400);
  });
});

describe("POST /api/auth/login y GET /api/auth/me", () => {
  const ID = "TEST-AUTH-LOGIN";

  beforeAll(async () => {
    await borrarCuentaDePrueba(ID);
    const isi = await prisma.carrera.findUniqueOrThrow({ where: { sigla: "isi" } });
    await crearEstudianteDePrueba({ carnet: ID, nombre: "Prueba Login", idCarrera: isi.id_carrera });
    // El helper no conoce contraseñas: se le pone una real para el login.
    await prisma.usuario.update({
      where: { identificacion: ID },
      data: { password_hash: await bcrypt.hash(PASSWORD, 4) },
    });
  });

  afterAll(async () => {
    await borrarCuentaDePrueba(ID);
  });

  it("inicia sesión con identificación y el token sirve para /auth/me", async () => {
    const login = await request(app).post("/api/auth/login").send({ identificacion: ID, password: PASSWORD });
    expect(login.status).toBe(200);
    expect(login.body.usuario.rol).toBe("estudiante");

    const me = await request(app).get("/api/auth/me").set("Authorization", `Bearer ${login.body.token}`);
    expect(me.status).toBe(200);
    expect(me.body.usuario.identificacion).toBe(ID);
    expect(me.body.estudiante.carnet).toBe(ID);
  });

  it("acepta el campo anterior 'carnet' durante la transición", async () => {
    const res = await request(app).post("/api/auth/login").send({ carnet: ID, password: PASSWORD });
    expect(res.status).toBe(200);
  });

  it("responde 401 con el mismo mensaje si la contraseña es incorrecta", async () => {
    const malaClave = await request(app).post("/api/auth/login").send({ identificacion: ID, password: "otra-clave" });
    const noExiste = await request(app).post("/api/auth/login").send({ identificacion: "NO-EXISTE-999", password: "x" });
    expect(malaClave.status).toBe(401);
    expect(malaClave.body.error).toBe(noExiste.body.error);
  });

  it("rechaza un token con el formato anterior a V12 (sin idUsuario ni rol)", async () => {
    const tokenViejo = jwt.sign({ carnet: ID, carreraSigla: "isi" }, process.env.JWT_SECRET!);
    const res = await request(app).get("/api/auth/me").set("Authorization", `Bearer ${tokenViejo}`);
    expect(res.status).toBe(401);
  });
});

describe("requirePermission", () => {
  // App mínima: aísla el middleware de cualquier ruta real.
  const mini = express();
  mini.get("/solo-admin", requireAuth, requirePermission("users:manage"), (_req, res) => {
    res.json({ ok: true });
  });

  const ESTUDIANTE = "TEST-AUTH-EST";
  const ADMIN = "TEST-AUTH-ADM";
  let tokenEstudiante: string;
  let tokenAdmin: string;

  beforeAll(async () => {
    await borrarCuentaDePrueba(ESTUDIANTE);
    await borrarCuentaDePrueba(ADMIN);
    const isi = await prisma.carrera.findUniqueOrThrow({ where: { sigla: "isi" } });
    tokenEstudiante = (await crearEstudianteDePrueba({ carnet: ESTUDIANTE, nombre: "Est", idCarrera: isi.id_carrera })).token;
    tokenAdmin = (
      await crearEstudianteDePrueba({ carnet: ADMIN, nombre: "Admin", idCarrera: isi.id_carrera, rol: "superadmin" })
    ).token;
  });

  afterAll(async () => {
    await borrarCuentaDePrueba(ESTUDIANTE);
    await borrarCuentaDePrueba(ADMIN);
  });

  it("deja pasar al rol con el permiso", async () => {
    const res = await request(mini).get("/solo-admin").set("Authorization", `Bearer ${tokenAdmin}`);
    expect(res.status).toBe(200);
  });

  it("responde 403 a un rol sin el permiso", async () => {
    const res = await request(mini).get("/solo-admin").set("Authorization", `Bearer ${tokenEstudiante}`);
    expect(res.status).toBe(403);
  });

  it("responde 401 sin token", async () => {
    const res = await request(mini).get("/solo-admin");
    expect(res.status).toBe(401);
  });
});
