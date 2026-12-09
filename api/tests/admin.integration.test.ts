import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import { createApp } from "../src/app";
import { prisma } from "../src/db";
import { borrarCuentaDePrueba, crearEstudianteDePrueba } from "./helpers/usuarios";

/**
 * Administración de cuentas (fase 3) contra la BD real: permisos,
 * revocación de sesión al cambiar el rol, auditoría y vínculo con el
 * catálogo de profesores. Las pruebas de un describe corren en orden y
 * construyen sobre el estado de la anterior.
 */

const app = createApp();

const ADMIN = "TEST-ADM-ADMIN";
const ESTUDIANTE = "TEST-ADM-EST";
const OBJETIVO = "TEST-ADM-OBJ";
const PROFE_CON_PERFIL = "TEST-ADM-PROF";
const CUENTAS = [ADMIN, ESTUDIANTE, OBJETIVO, PROFE_CON_PERFIL];
const PREFIJO_PROFESOR = "TEST PROFESOR SIHA";

async function limpiar() {
  for (const id of CUENTAS) await borrarCuentaDePrueba(id);
  await prisma.profesor.deleteMany({ where: { nombre: { startsWith: PREFIJO_PROFESOR } } });
}

describe("API de administración (/api/admin)", () => {
  let tokenAdmin: string;
  let tokenEstudiante: string;
  let tokenObjetivo: string;
  let idAdmin: number;
  let idEstudiante: number;
  let idObjetivo: number;
  let idProfesor1: number;
  let idProfesor2: number;

  beforeAll(async () => {
    await limpiar();
    const isi = await prisma.carrera.findUniqueOrThrow({ where: { sigla: "isi" } });
    const crear = (carnet: string, rol?: "superadmin" | "profesor") =>
      crearEstudianteDePrueba({ carnet, nombre: `Prueba ${carnet}`, idCarrera: isi.id_carrera, rol });

    ({ token: tokenAdmin, idUsuario: idAdmin } = await crear(ADMIN, "superadmin"));
    ({ token: tokenEstudiante, idUsuario: idEstudiante } = await crear(ESTUDIANTE));
    ({ token: tokenObjetivo, idUsuario: idObjetivo } = await crear(OBJETIVO));

    idProfesor1 = (await prisma.profesor.create({ data: { nombre: `${PREFIJO_PROFESOR} UNO` } })).id_profesor;
    idProfesor2 = (await prisma.profesor.create({ data: { nombre: `${PREFIJO_PROFESOR} DOS` } })).id_profesor;
  });

  afterAll(limpiar);

  const comoAdmin = (r: request.Test) => r.set("Authorization", `Bearer ${tokenAdmin}`);

  describe("permisos", () => {
    it("401 sin token", async () => {
      expect((await request(app).get("/api/admin/usuarios")).status).toBe(401);
    });

    it("403 para un estudiante (no tiene users:manage)", async () => {
      const res = await request(app).get("/api/admin/usuarios").set("Authorization", `Bearer ${tokenEstudiante}`);
      expect(res.status).toBe(403);
    });

    it("un profesor con perfil de estudiante NO puede usar las rutas de estudiante (plan:own)", async () => {
      const isi = await prisma.carrera.findUniqueOrThrow({ where: { sigla: "isi" } });
      const profe = await crearEstudianteDePrueba({
        carnet: PROFE_CON_PERFIL,
        nombre: "Profe con perfil",
        idCarrera: isi.id_carrera,
        rol: "profesor",
      });
      const res = await request(app)
        .get(`/api/estudiantes/${PROFE_CON_PERFIL}/malla-progreso`)
        .set("Authorization", `Bearer ${profe.token}`);
      expect(res.status).toBe(403);
    });
  });

  describe("GET /api/admin/usuarios", () => {
    it("busca por identificación y devuelve los datos del panel", async () => {
      const res = await comoAdmin(request(app).get("/api/admin/usuarios?buscar=TEST-ADM"));
      expect(res.status).toBe(200);
      expect(res.body.total).toBeGreaterThanOrEqual(3);
      const objetivo = res.body.usuarios.find((u: { identificacion: string }) => u.identificacion === OBJETIVO);
      expect(objetivo).toMatchObject({ rol: "estudiante", carrera: { sigla: "isi" }, profesor: null });
      // Totales globales para los filtros del panel (no dependen de la búsqueda).
      expect(res.body.resumen.porRol.superadmin).toBeGreaterThanOrEqual(1);
      expect(res.body.resumen.profesoresSinVincular).toBeTypeOf("number");
    });

    it("filtra por rol", async () => {
      const res = await comoAdmin(request(app).get("/api/admin/usuarios?buscar=TEST-ADM&rol=superadmin"));
      expect(res.body.usuarios.map((u: { identificacion: string }) => u.identificacion)).toEqual([ADMIN]);
    });

    it("400 con un rol inexistente", async () => {
      expect((await comoAdmin(request(app).get("/api/admin/usuarios?rol=admin"))).status).toBe(400);
    });
  });

  describe("PATCH /api/admin/usuarios/:id/rol", () => {
    it("cambia el rol, lo audita y revoca la sesión vieja de esa persona", async () => {
      const res = await comoAdmin(request(app).patch(`/api/admin/usuarios/${idObjetivo}/rol`).send({ rol: "profesor" }));
      expect(res.status).toBe(200);
      expect(res.body.rol).toBe("profesor");

      const auditoria = await prisma.auditoria_rol.findFirstOrThrow({ where: { id_usuario: idObjetivo } });
      expect(auditoria).toMatchObject({ id_actor: idAdmin, rol_anterior: "estudiante", rol_nuevo: "profesor" });

      // El token que tenía como estudiante ya no sirve: debe volver a entrar.
      const me = await request(app).get("/api/auth/me").set("Authorization", `Bearer ${tokenObjetivo}`);
      expect(me.status).toBe(401);
    });

    it("el historial muestra el cambio con quién lo hizo", async () => {
      const res = await comoAdmin(request(app).get(`/api/admin/usuarios/${idObjetivo}/historial`));
      expect(res.status).toBe(200);
      expect(res.body).toHaveLength(1);
      expect(res.body[0]).toMatchObject({ rolAnterior: "estudiante", rolNuevo: "profesor", actor: `Prueba ${ADMIN}` });
    });

    it("una cuenta profesor sin vincular cuenta en el resumen", async () => {
      const res = await comoAdmin(request(app).get("/api/admin/usuarios?buscar=TEST-ADM"));
      expect(res.body.resumen.profesoresSinVincular).toBeGreaterThanOrEqual(1);
    });

    it("asignar el mismo rol no audita de nuevo", async () => {
      await comoAdmin(request(app).patch(`/api/admin/usuarios/${idObjetivo}/rol`).send({ rol: "profesor" }));
      expect(await prisma.auditoria_rol.count({ where: { id_usuario: idObjetivo } })).toBe(1);
    });

    it("409 si el superadmin intenta cambiar su propio rol", async () => {
      const res = await comoAdmin(request(app).patch(`/api/admin/usuarios/${idAdmin}/rol`).send({ rol: "estudiante" }));
      expect(res.status).toBe(409);
    });

    it("400 con un rol inválido y 404 con una cuenta inexistente", async () => {
      expect((await comoAdmin(request(app).patch(`/api/admin/usuarios/${idObjetivo}/rol`).send({ rol: "admin" }))).status).toBe(400);
      expect((await comoAdmin(request(app).patch("/api/admin/usuarios/999999999/rol").send({ rol: "profesor" }))).status).toBe(404);
    });
  });

  describe("vínculo con el catálogo de profesores", () => {
    it("el catálogo se puede buscar", async () => {
      const res = await comoAdmin(request(app).get(`/api/admin/profesores?buscar=${encodeURIComponent(PREFIJO_PROFESOR)}`));
      expect(res.status).toBe(200);
      expect(res.body).toHaveLength(2);
    });

    it("409 si la cuenta no tiene rol profesor", async () => {
      const res = await comoAdmin(
        request(app).put(`/api/admin/usuarios/${idEstudiante}/profesor`).send({ idProfesor: idProfesor1 })
      );
      expect(res.status).toBe(409);
    });

    it("vincula una cuenta profesor", async () => {
      const res = await comoAdmin(
        request(app).put(`/api/admin/usuarios/${idObjetivo}/profesor`).send({ idProfesor: idProfesor1 })
      );
      expect(res.status).toBe(200);
      expect(res.body.profesor).toEqual({ idProfesor: idProfesor1, nombre: `${PREFIJO_PROFESOR} UNO` });
    });

    it("409 si ese profesor ya pertenece a otra cuenta", async () => {
      await comoAdmin(request(app).patch(`/api/admin/usuarios/${idEstudiante}/rol`).send({ rol: "profesor" }));
      const res = await comoAdmin(
        request(app).put(`/api/admin/usuarios/${idEstudiante}/profesor`).send({ idProfesor: idProfesor1 })
      );
      expect(res.status).toBe(409);
    });

    it("re-vincular reemplaza el profesor anterior", async () => {
      await comoAdmin(request(app).put(`/api/admin/usuarios/${idObjetivo}/profesor`).send({ idProfesor: idProfesor2 }));
      const p1 = await prisma.profesor.findUniqueOrThrow({ where: { id_profesor: idProfesor1 } });
      const p2 = await prisma.profesor.findUniqueOrThrow({ where: { id_profesor: idProfesor2 } });
      expect(p1.id_usuario).toBeNull();
      expect(p2.id_usuario).toBe(idObjetivo);
    });

    it("dejar de ser profesor suelta el vínculo", async () => {
      await comoAdmin(request(app).patch(`/api/admin/usuarios/${idObjetivo}/rol`).send({ rol: "estudiante" }));
      const p2 = await prisma.profesor.findUniqueOrThrow({ where: { id_profesor: idProfesor2 } });
      expect(p2.id_usuario).toBeNull();
    });

    it("DELETE desvincula y es idempotente", async () => {
      const ruta = `/api/admin/usuarios/${idEstudiante}/profesor`;
      await comoAdmin(request(app).put(ruta).send({ idProfesor: idProfesor1 }));
      expect((await comoAdmin(request(app).delete(ruta))).status).toBe(204);
      expect((await comoAdmin(request(app).delete(ruta))).status).toBe(204);
      const p1 = await prisma.profesor.findUniqueOrThrow({ where: { id_profesor: idProfesor1 } });
      expect(p1.id_usuario).toBeNull();
    });
  });
});
