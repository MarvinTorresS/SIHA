import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import { createApp } from "../src/app";
import { prisma } from "../src/db";
import { resolvePeriod } from "../src/services/periodo.service";
import { borrarCuentaDePrueba, crearUsuarioDePrueba } from "./helpers/usuarios";

/**
 * Planificación docente (/api/docencia/agenda, /bloques, /evaluaciones)
 * contra la BD real: dueño desde el token, IDOR (lo ajeno responde 404),
 * ciclo finalizado de solo lectura y "Copiar del ciclo anterior".
 */

const app = createApp();

const PROFE = "TEST-PLAN-PROF";
const OTRO_PROFE = "TEST-PLAN-PROF2";
const PREFIJO_PROFESOR = "TEST PROFESOR PLANIFICACION";
const NRC_PROPIA = "T9981";
const NRC_AJENA = "T9982";
const NRC_ANTERIOR = "T9983";
// Códigos de 1900: quedan "antes" de cualquier período real (comparación de texto).
const PERIODO_ANTERIOR = "190010";
const PERIODO_FINALIZADO = "190020";

const hora = (hhmm: string) => new Date(`1970-01-01T${hhmm}:00Z`);
const fecha = (s: string) => new Date(`${s}T00:00:00Z`);

async function limpiar() {
  await prisma.seccion.deleteMany({ where: { nrc: { in: [NRC_PROPIA, NRC_AJENA, NRC_ANTERIOR] } } });
  await prisma.profesor.deleteMany({ where: { nombre: { startsWith: PREFIJO_PROFESOR } } });
  await prisma.periodo.deleteMany({ where: { codigo: { in: [PERIODO_ANTERIOR, PERIODO_FINALIZADO] } } });
  await borrarCuentaDePrueba(PROFE);
  await borrarCuentaDePrueba(OTRO_PROFE);
}

const BLOQUE = { tipo: "consulta", dia: "Martes", horaInicio: "10:00", horaFin: "11:00", lugar: "Oficina 21" };

describe("planificación docente (/api/docencia)", () => {
  let token: string;
  let tokenOtro: string;
  let idProfesor: number;
  let codigoPeriodo: string;

  const como = (t: string) => (r: request.Test) => r.set("Authorization", `Bearer ${t}`);
  const comoProfe = (r: request.Test) => como(token)(r);

  beforeAll(async () => {
    await limpiar();
    const periodo = await resolvePeriod();
    codigoPeriodo = periodo.codigo;

    let idUsuario: number;
    ({ token, idUsuario } = await crearUsuarioDePrueba({ identificacion: PROFE, nombre: "Prueba Plan", rol: "profesor" }));
    const otro = await crearUsuarioDePrueba({ identificacion: OTRO_PROFE, nombre: "Prueba Plan 2", rol: "profesor" });
    tokenOtro = otro.token;

    idProfesor = (await prisma.profesor.create({ data: { nombre: `${PREFIJO_PROFESOR} UNO`, id_usuario: idUsuario } }))
      .id_profesor;
    const idOtro = (
      await prisma.profesor.create({ data: { nombre: `${PREFIJO_PROFESOR} DOS`, id_usuario: otro.idUsuario } })
    ).id_profesor;

    const base = { codigo_curso_banner: "TST998", titulo: "CURSO PLAN", id_periodo: periodo.id_periodo, creditos: 3 };
    await prisma.seccion.create({
      data: {
        ...base,
        nrc: NRC_PROPIA,
        numero_seccion: "01",
        id_profesor: idProfesor,
        // Miércoles 13 ene -> el ciclo arranca el lunes 11; fin a las 17 semanas.
        fecha_inicio: fecha("2027-01-13"),
        fecha_fin: fecha("2027-05-08"),
        horario_bloque: { create: { dia: "Martes", hora_inicio: hora("10:00"), hora_fin: hora("11:50"), aula: "A-1" } },
      },
    });
    await prisma.seccion.create({ data: { ...base, nrc: NRC_AJENA, numero_seccion: "02", id_profesor: idOtro } });

    // Ciclo anterior (inactivo) con un bloque para copiar.
    const anterior = await prisma.periodo.create({
      data: { codigo: PERIODO_ANTERIOR, nombre: "Ciclo de prueba anterior", anio: 1900, ciclo: 1, activo: false },
    });
    await prisma.bloque_personal.create({
      data: {
        id_profesor: idProfesor,
        id_periodo: anterior.id_periodo,
        tipo: "consulta",
        dia: "Lunes",
        hora_inicio: hora("14:00"),
        hora_fin: hora("16:00"),
        lugar: "Oficina 21",
      },
    });
    // Consulta del grupo 01 de TST998 en el ciclo anterior (otro NRC): al
    // copiarla debe caer en el grupo 01 de TST998 de este ciclo.
    const seccionAnterior = await prisma.seccion.create({
      data: { ...base, id_periodo: anterior.id_periodo, nrc: NRC_ANTERIOR, numero_seccion: "01", id_profesor: idProfesor },
    });
    await prisma.bloque_personal.create({
      data: {
        id_profesor: idProfesor,
        id_periodo: anterior.id_periodo,
        id_seccion: seccionAnterior.id_seccion,
        tipo: "consulta",
        dia: "Sábado",
        hora_inicio: hora("09:00"),
        hora_fin: hora("10:00"),
      },
    });
  });

  afterAll(limpiar);

  describe("agenda", () => {
    it("trae el calendario deducido de Banner y ofrece copiar del ciclo anterior", async () => {
      const res = await comoProfe(request(app).get(`/api/docencia/agenda?periodo=${codigoPeriodo}`));
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({
        vinculado: true,
        soloLectura: false,
        calendario: { inicio: "2027-01-11", semanas: 17 },
        bloques: [],
        evaluaciones: [],
        cicloAnterior: { codigo: PERIODO_ANTERIOR, bloques: 2 },
      });
    });

    it("401 sin token", async () => {
      expect((await request(app).get("/api/docencia/agenda")).status).toBe(401);
    });
  });

  describe("bloques propios", () => {
    let idBloque: number;

    it("crea un bloque y lo devuelve normalizado (sin grupo = todos)", async () => {
      const res = await comoProfe(request(app).post(`/api/docencia/bloques?periodo=${codigoPeriodo}`).send(BLOQUE));
      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({ ...BLOQUE, nrc: null, modalidad: "presencial", visible: true });
      idBloque = res.body.id;
    });

    it("asocia la consulta a UN grupo propio, y 404 con un grupo ajeno", async () => {
      const propio = await comoProfe(
        request(app).post(`/api/docencia/bloques?periodo=${codigoPeriodo}`).send({ ...BLOQUE, dia: "Viernes", nrc: NRC_PROPIA })
      );
      expect(propio.status).toBe(201);
      expect(propio.body.nrc).toBe(NRC_PROPIA);
      await comoProfe(request(app).delete(`/api/docencia/bloques/${propio.body.id}`));

      const ajeno = await comoProfe(
        request(app).post(`/api/docencia/bloques?periodo=${codigoPeriodo}`).send({ ...BLOQUE, nrc: NRC_AJENA })
      );
      expect(ajeno.status).toBe(404);
    });

    it("400 con datos inválidos (fin antes del inicio)", async () => {
      const res = await comoProfe(
        request(app).post(`/api/docencia/bloques?periodo=${codigoPeriodo}`).send({ ...BLOQUE, horaFin: "09:00" })
      );
      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/fin/);
    });

    it("lo edita y lo borra su dueño", async () => {
      const put = await comoProfe(
        request(app).put(`/api/docencia/bloques/${idBloque}`).send({ ...BLOQUE, horaFin: "12:00", visible: false })
      );
      expect(put.status).toBe(200);
      expect(put.body).toMatchObject({ horaFin: "12:00", visible: false });
    });

    it("otro profesor recibe 404 (no se revela que existe)", async () => {
      const put = await como(tokenOtro)(request(app).put(`/api/docencia/bloques/${idBloque}`).send(BLOQUE));
      expect(put.status).toBe(404);
      const del = await como(tokenOtro)(request(app).delete(`/api/docencia/bloques/${idBloque}`));
      expect(del.status).toBe(404);
    });

    it("copia del ciclo anterior sin duplicar y lleva cada consulta a su grupo de este ciclo", async () => {
      const uno = await comoProfe(request(app).post(`/api/docencia/bloques/copiar?periodo=${codigoPeriodo}`));
      expect(uno.status).toBe(200);
      expect(uno.body).toMatchObject({ copiados: 2, desde: { codigo: PERIODO_ANTERIOR } });
      const dos = await comoProfe(request(app).post(`/api/docencia/bloques/copiar?periodo=${codigoPeriodo}`));
      expect(dos.body.copiados).toBe(0);

      const agenda = await comoProfe(request(app).get(`/api/docencia/agenda?periodo=${codigoPeriodo}`));
      // Ordenados por día. El del sábado era del grupo 01 (NRC viejo) y
      // ahora es del grupo 01 de este ciclo (NRC nuevo).
      expect(agenda.body.bloques.map((b: { dia: string; nrc: string | null }) => [b.dia, b.nrc])).toEqual([
        ["Lunes", null],
        ["Martes", null],
        ["Sábado", NRC_PROPIA],
      ]);
    });

    it("borra el bloque (204)", async () => {
      expect((await comoProfe(request(app).delete(`/api/docencia/bloques/${idBloque}`))).status).toBe(204);
      expect((await comoProfe(request(app).delete(`/api/docencia/bloques/${idBloque}`))).status).toBe(404);
    });

    it("un ciclo finalizado es de solo lectura (409)", async () => {
      const fin = await prisma.periodo.create({
        data: { codigo: PERIODO_FINALIZADO, nombre: "Ciclo de prueba finalizado", anio: 1900, ciclo: 2, activo: false },
      });
      const viejo = await prisma.bloque_personal.create({
        data: { id_profesor: idProfesor, id_periodo: fin.id_periodo, tipo: "otro", dia: "Lunes", hora_inicio: hora("08:00"), hora_fin: hora("09:00") },
      });
      const res = await comoProfe(request(app).put(`/api/docencia/bloques/${viejo.id_bloque}`).send(BLOQUE));
      expect(res.status).toBe(409);
    });
  });

  describe("evaluaciones", () => {
    let idEval: number;

    it("crea una evaluación en una sección propia", async () => {
      const res = await comoProfe(
        request(app)
          .post(`/api/docencia/evaluaciones?periodo=${codigoPeriodo}`)
          .send({ nrc: NRC_PROPIA, tipo: "quiz", semana: 4, dia: "Martes", titulo: "Quiz 1" })
      );
      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({ nrc: NRC_PROPIA, codigoCurso: "TST998", semana: 4, visible: true });
      idEval = res.body.id;
    });

    it("acepta la semana 17 porque el ciclo de Banner tiene 17, pero no la 18", async () => {
      const ok = await comoProfe(
        request(app).put(`/api/docencia/evaluaciones/${idEval}`).send({ nrc: NRC_PROPIA, tipo: "final", semana: 17, dia: "Martes" })
      );
      expect(ok.status).toBe(200);
      const mal = await comoProfe(
        request(app).put(`/api/docencia/evaluaciones/${idEval}`).send({ nrc: NRC_PROPIA, tipo: "final", semana: 18, dia: "Martes" })
      );
      expect(mal.status).toBe(400);
    });

    it("404 en la sección de otro profesor", async () => {
      const res = await comoProfe(
        request(app)
          .post(`/api/docencia/evaluaciones?periodo=${codigoPeriodo}`)
          .send({ nrc: NRC_AJENA, tipo: "quiz", semana: 2, dia: "Lunes" })
      );
      expect(res.status).toBe(404);
    });

    it("la agenda la lista y el otro profesor no puede borrarla", async () => {
      const agenda = await comoProfe(request(app).get(`/api/docencia/agenda?periodo=${codigoPeriodo}`));
      expect(agenda.body.evaluaciones).toHaveLength(1);
      expect((await como(tokenOtro)(request(app).delete(`/api/docencia/evaluaciones/${idEval}`))).status).toBe(404);
      expect((await comoProfe(request(app).delete(`/api/docencia/evaluaciones/${idEval}`))).status).toBe(204);
    });
  });
});
