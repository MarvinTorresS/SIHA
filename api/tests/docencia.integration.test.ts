import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import { createApp } from "../src/app";
import { prisma } from "../src/db";
import { resolvePeriod } from "../src/services/periodo.service";
import { borrarCuentaDePrueba, crearEstudianteDePrueba, crearUsuarioDePrueba } from "./helpers/usuarios";

/**
 * Vista del profesor (/api/docencia) contra la BD real: permisos, cuenta
 * sin vincular y aislamiento (cada profesor ve SOLO sus secciones).
 */

const app = createApp();

const PROFE = "TEST-DOC-PROF";
const ESTUDIANTE = "TEST-DOC-EST";
const PREFIJO_PROFESOR = "TEST PROFESOR DOCENCIA";
const NRC_PROPIA = "T9991";
const NRC_AJENA = "T9992";

async function limpiar() {
  await prisma.seccion.deleteMany({ where: { nrc: { in: [NRC_PROPIA, NRC_AJENA] } } });
  await prisma.profesor.deleteMany({ where: { nombre: { startsWith: PREFIJO_PROFESOR } } });
  await borrarCuentaDePrueba(PROFE);
  await borrarCuentaDePrueba(ESTUDIANTE);
}

/** Hora TIME de Postgres tal como la escribe Prisma (fecha epoch). */
const hora = (hhmm: string) => new Date(`1970-01-01T${hhmm}:00Z`);

describe("API de docencia (/api/docencia)", () => {
  let tokenProfe: string;
  let tokenEstudiante: string;
  let idUsuarioProfe: number;
  let idProfesor: number;
  let codigoPeriodo: string;

  beforeAll(async () => {
    await limpiar();
    const periodo = await resolvePeriod();
    codigoPeriodo = periodo.codigo;
    const isi = await prisma.carrera.findUniqueOrThrow({ where: { sigla: "isi" } });

    ({ token: tokenProfe, idUsuario: idUsuarioProfe } = await crearUsuarioDePrueba({
      identificacion: PROFE,
      nombre: "Prueba Profesor",
      rol: "profesor",
    }));
    ({ token: tokenEstudiante } = await crearEstudianteDePrueba({
      carnet: ESTUDIANTE,
      nombre: "Prueba Estudiante",
      idCarrera: isi.id_carrera,
    }));

    idProfesor = (await prisma.profesor.create({ data: { nombre: `${PREFIJO_PROFESOR} UNO` } })).id_profesor;
    const otro = await prisma.profesor.create({ data: { nombre: `${PREFIJO_PROFESOR} DOS` } });

    // Sin id_curso a propósito: la vista debe caer en los datos de Banner.
    const base = { codigo_curso_banner: "TST999", titulo: "CURSO DE PRUEBA", id_periodo: periodo.id_periodo, creditos: 3 };
    await prisma.seccion.create({
      data: {
        ...base,
        nrc: NRC_PROPIA,
        numero_seccion: "01",
        id_profesor: idProfesor,
        inscritos: 12,
        capacidad: 30,
        horario_bloque: { create: { dia: "Lunes", hora_inicio: hora("07:00"), hora_fin: hora("09:50"), aula: "A-12" } },
      },
    });
    await prisma.seccion.create({ data: { ...base, nrc: NRC_AJENA, numero_seccion: "02", id_profesor: otro.id_profesor } });
  });

  afterAll(limpiar);

  const comoProfe = (r: request.Test) => r.set("Authorization", `Bearer ${tokenProfe}`);

  describe("permisos", () => {
    it("401 sin token", async () => {
      expect((await request(app).get("/api/docencia/secciones")).status).toBe(401);
    });

    it("403 para un estudiante (no tiene schedule:teaching)", async () => {
      const res = await request(app).get("/api/docencia/secciones").set("Authorization", `Bearer ${tokenEstudiante}`);
      expect(res.status).toBe(403);
    });
  });

  describe("cuenta sin vincular", () => {
    it("200 con vinculado=false y sin secciones (no es un error)", async () => {
      const res = await comoProfe(request(app).get("/api/docencia/secciones"));
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ vinculado: false, profesor: null, secciones: [] });
      expect(res.body.periodo.codigo).toBe(codigoPeriodo);
    });
  });

  describe("cuenta vinculada", () => {
    beforeAll(async () => {
      await prisma.profesor.update({ where: { id_profesor: idProfesor }, data: { id_usuario: idUsuarioProfe } });
    });

    it("devuelve solo SUS secciones, con el formato de Mi Horario", async () => {
      const res = await comoProfe(request(app).get(`/api/docencia/secciones?periodo=${codigoPeriodo}`));
      expect(res.status).toBe(200);
      expect(res.body.vinculado).toBe(true);
      expect(res.body.profesor).toBe(`${PREFIJO_PROFESOR} UNO`);

      const nrcs = res.body.secciones.map((s: { nrc: string }) => s.nrc);
      expect(nrcs).toContain(NRC_PROPIA);
      expect(nrcs).not.toContain(NRC_AJENA);

      const propia = res.body.secciones.find((s: { nrc: string }) => s.nrc === NRC_PROPIA);
      expect(propia).toMatchObject({
        codigoCurso: "TST999",
        titulo: "CURSO DE PRUEBA",
        seccion: "01",
        creditos: 3,
        inscritos: 12,
        capacidad: 30,
        horarios: [{ dia: "Lunes", horaInicio: "07:00", horaFin: "09:50", aula: "A-12" }],
      });
    });

    it("lista el ciclo activo en el selector", async () => {
      const res = await comoProfe(request(app).get("/api/docencia/periodos"));
      expect(res.status).toBe(200);
      expect(res.body.map((p: { codigo: string }) => p.codigo)).toContain(codigoPeriodo);
    });

    it("400 con un período que no existe", async () => {
      const res = await comoProfe(request(app).get("/api/docencia/secciones?periodo=000000"));
      expect(res.status).toBe(400);
    });
  });
});
