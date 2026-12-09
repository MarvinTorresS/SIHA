import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import { createApp } from "../src/app";
import { prisma } from "../src/db";
import { resolvePeriod } from "../src/services/periodo.service";
import { borrarCuentaDePrueba, crearEstudianteDePrueba } from "./helpers/usuarios";

/**
 * GET /api/estudiantes/:carnet/agenda contra la BD real: el estudiante ve
 * lo VISIBLE de SUS secciones y de SUS profesores, y nada más.
 */

const app = createApp();

const CARNET = "TEST-AGENDA-EST";
const OTRO_CARNET = "TEST-AGENDA-EST2";
const PREFIJO_PROFESOR = "TEST PROFESOR AGENDA";
const CODIGO_CURSO = "TSTAG1";
const NRC_SUYA = "T9971";
const NRC_AJENA = "T9972";
const NRC_OTRO_GRUPO = "T9973";

const hora = (hhmm: string) => new Date(`1970-01-01T${hhmm}:00Z`);
const fecha = (s: string) => new Date(`${s}T00:00:00Z`);

async function limpiar() {
  await borrarCuentaDePrueba(CARNET);
  await borrarCuentaDePrueba(OTRO_CARNET);
  await prisma.seccion.deleteMany({ where: { nrc: { in: [NRC_SUYA, NRC_AJENA, NRC_OTRO_GRUPO] } } });
  await prisma.curso.deleteMany({ where: { codigo: CODIGO_CURSO } });
  await prisma.profesor.deleteMany({ where: { nombre: { startsWith: PREFIJO_PROFESOR } } });
}

describe("agenda del estudiante (/api/estudiantes/:carnet/agenda)", () => {
  let token: string;
  let tokenOtro: string;

  beforeAll(async () => {
    await limpiar();
    const periodo = await resolvePeriod();
    const isi = await prisma.carrera.findUniqueOrThrow({ where: { sigla: "isi" } });

    let idEstudiante: number | null;
    ({ token, idEstudiante } = await crearEstudianteDePrueba({ carnet: CARNET, nombre: "Agenda Est", idCarrera: isi.id_carrera }));
    ({ token: tokenOtro } = await crearEstudianteDePrueba({ carnet: OTRO_CARNET, nombre: "Agenda Otro", idCarrera: isi.id_carrera }));

    const profe = await prisma.profesor.create({ data: { nombre: `${PREFIJO_PROFESOR} UNO` } });
    const otroProfe = await prisma.profesor.create({ data: { nombre: `${PREFIJO_PROFESOR} DOS` } });
    const curso = await prisma.curso.create({ data: { codigo: CODIGO_CURSO, nombre: "CURSO AGENDA", creditos: 3 } });

    const base = { codigo_curso_banner: CODIGO_CURSO, titulo: "CURSO AGENDA", id_periodo: periodo.id_periodo, creditos: 3 };
    const suya = await prisma.seccion.create({
      data: {
        ...base,
        nrc: NRC_SUYA,
        numero_seccion: "01",
        id_profesor: profe.id_profesor,
        id_curso: curso.id_curso,
        fecha_inicio: fecha("2027-01-11"),
        fecha_fin: fecha("2027-05-01"),
        horario_bloque: { create: { dia: "Lunes", hora_inicio: hora("08:00"), hora_fin: hora("09:50"), aula: "A-1" } },
      },
    });
    const ajena = await prisma.seccion.create({
      data: { ...base, nrc: NRC_AJENA, numero_seccion: "02", id_profesor: otroProfe.id_profesor, id_curso: curso.id_curso },
    });
    // Otro grupo del MISMO profesor, en el que el estudiante no está.
    const otroGrupo = await prisma.seccion.create({
      data: { ...base, nrc: NRC_OTRO_GRUPO, numero_seccion: "03", id_profesor: profe.id_profesor, id_curso: curso.id_curso },
    });

    await prisma.historial_curso.create({
      data: { id_estudiante: idEstudiante!, id_curso: curso.id_curso, estado: "cursando", id_seccion: suya.id_seccion, id_periodo: periodo.id_periodo },
    });

    await prisma.evaluacion.createMany({
      data: [
        { id_seccion: suya.id_seccion, tipo: "quiz", semana: 4, dia: "Lunes", titulo: "Quiz visible" },
        { id_seccion: suya.id_seccion, tipo: "parcial", semana: 8, dia: "Lunes", titulo: "Privado", visible: false },
        { id_seccion: ajena.id_seccion, tipo: "quiz", semana: 4, dia: "Lunes", titulo: "De otra sección" },
      ],
    });
    const bloque = { id_periodo: periodo.id_periodo, tipo: "consulta", dia: "Miércoles", hora_inicio: hora("10:00"), hora_fin: hora("12:00") };
    await prisma.bloque_personal.createMany({
      data: [
        { ...bloque, id_profesor: profe.id_profesor, lugar: "Oficina 21" },
        { ...bloque, id_profesor: profe.id_profesor, id_seccion: suya.id_seccion, dia: "Jueves", lugar: "Oficina 21" },
        { ...bloque, id_profesor: profe.id_profesor, id_seccion: otroGrupo.id_seccion, dia: "Viernes", lugar: "Lab 9" },
        { ...bloque, id_profesor: profe.id_profesor, tipo: "reunion", visible: false },
        { ...bloque, id_profesor: otroProfe.id_profesor, lugar: "Oficina 99" },
      ],
    });
  });

  afterAll(limpiar);

  it("devuelve solo lo visible de sus secciones y de su profesor (su grupo + 'todos los grupos')", async () => {
    const res = await request(app).get(`/api/estudiantes/${CARNET}/agenda`).set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.calendario).toEqual({ inicio: "2027-01-11", semanas: 16 });
    expect(res.body.evaluaciones).toEqual([
      { id: expect.any(Number), nrc: NRC_SUYA, codigoCurso: CODIGO_CURSO, tipo: "quiz", semana: 4, dia: "Lunes", titulo: "Quiz visible" },
    ]);
    // Miércoles = para todos sus grupos (nrc null); jueves = de SU grupo.
    // El del viernes es de otro grupo del mismo profesor: no le llega.
    expect(res.body.bloquesProfesores.map((b: { dia: string; nrc: string | null }) => [b.dia, b.nrc])).toEqual([
      ["Miércoles", null],
      ["Jueves", NRC_SUYA],
    ]);
    expect(res.body.bloquesProfesores[0]).toMatchObject({ profesor: `${PREFIJO_PROFESOR} UNO`, tipo: "consulta", lugar: "Oficina 21" });
    // El DTO del estudiante no expone la columna visible.
    expect(res.body.evaluaciones[0]).not.toHaveProperty("visible");
  });

  it("un estudiante sin matrícula no ve nada de nadie", async () => {
    const res = await request(app).get(`/api/estudiantes/${OTRO_CARNET}/agenda`).set("Authorization", `Bearer ${tokenOtro}`);
    expect(res.status).toBe(200);
    expect(res.body.evaluaciones).toEqual([]);
    expect(res.body.bloquesProfesores).toEqual([]);
  });

  it("403 al pedir la agenda de otro carnet", async () => {
    const res = await request(app).get(`/api/estudiantes/${CARNET}/agenda`).set("Authorization", `Bearer ${tokenOtro}`);
    expect(res.status).toBe(403);
  });
});
