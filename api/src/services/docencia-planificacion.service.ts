import type { bloque_personal, evaluacion, periodo } from "@prisma/client";
import { prisma } from "../db";
import { idProfesorDe } from "./docencia.service";
import { calendarioDelPeriodo } from "./calendario-ciclo.service";
import { resolvePeriod, resolveTeachingPeriod } from "./periodo.service";
import { formatHora } from "./seccion-dto";
import {
  DIAS_SEMANA,
  ValidacionError,
  aMinutos,
  validarBloque,
  validarEvaluacion,
  type BloqueInput,
  type CalendarioCiclo,
  type EvaluacionInput,
} from "./docencia-reglas";

/**
 * Planificación docente: bloques propios (consulta, reunión...) y
 * evaluaciones, sobre las secciones que el profesor imparte.
 *
 * Mismas reglas de seguridad que docencia.service.ts:
 *   - el profesor sale SIEMPRE del token (idUsuario -> profesor.id_usuario);
 *   - un id ajeno responde 404, igual que uno inexistente: no se revela
 *     que el recurso existe (IDOR);
 *   - solo se escribe en ciclos ACTIVOS: un ciclo finalizado es historia.
 */

/** La cuenta tiene rol profesor pero nadie la vinculó con Banner -> 409. */
export class SinVinculoError extends Error {
  constructor() {
    super("Tu cuenta todavía no está vinculada con Banner");
  }
}
/** El recurso no existe o no es del profesor -> 404 (mismo mensaje a propósito). */
export class NoEncontradoError extends Error {}
/** Se intentó cambiar algo de un ciclo finalizado -> 409. */
export class CicloSoloLecturaError extends Error {
  constructor() {
    super("Ese ciclo ya finalizó: sus bloques y evaluaciones son de solo lectura");
  }
}

export interface BloquePersonalDTO {
  id: number;
  /** Grupo del bloque; null = todos los grupos del profesor. */
  nrc: string | null;
  tipo: string;
  dia: string;
  horaInicio: string;
  horaFin: string;
  modalidad: string;
  lugar: string;
  enlace: string;
  nota: string;
  visible: boolean;
}

export interface EvaluacionDTO {
  id: number;
  nrc: string;
  codigoCurso: string;
  tipo: string;
  semana: number;
  dia: string;
  titulo: string;
  visible: boolean;
}

export interface AgendaDocencia {
  vinculado: boolean;
  /** true si el ciclo ya terminó: la pantalla esconde "Agregar". */
  soloLectura: boolean;
  calendario: CalendarioCiclo;
  bloques: BloquePersonalDTO[];
  evaluaciones: EvaluacionDTO[];
  /** Último ciclo anterior con bloques propios, para ofrecer "Copiar". */
  cicloAnterior: { codigo: string; nombre: string; bloques: number } | null;
}

// ---------------------------------------------------------------------------
// Conversión BD <-> DTO
// ---------------------------------------------------------------------------

/** "HH:MM" -> valor TIME tal como lo escribe Prisma (fecha epoch, UTC). */
const aTime = (hhmm: string) => new Date(`1970-01-01T${hhmm}:00Z`);

const indiceDia = (dia: string) => (DIAS_SEMANA as readonly string[]).indexOf(dia);

type BloqueConSeccion = bloque_personal & { seccion: { nrc: string } | null };

function aBloqueDTO(b: BloqueConSeccion): BloquePersonalDTO {
  return {
    id: b.id_bloque,
    nrc: b.seccion?.nrc ?? null,
    tipo: b.tipo,
    dia: b.dia,
    horaInicio: formatHora(b.hora_inicio),
    horaFin: formatHora(b.hora_fin),
    modalidad: b.modalidad,
    lugar: b.lugar,
    enlace: b.enlace,
    nota: b.nota,
    visible: b.visible,
  };
}

function aEvaluacionDTO(e: evaluacion & { seccion: { nrc: string; codigo_curso_banner: string } }): EvaluacionDTO {
  return {
    id: e.id_evaluacion,
    nrc: e.seccion.nrc,
    codigoCurso: e.seccion.codigo_curso_banner,
    tipo: e.tipo,
    semana: e.semana,
    dia: e.dia,
    titulo: e.titulo,
    visible: e.visible,
  };
}

/** Campos de la tabla; id_seccion ya resuelto (el input trae el NRC). */
function datosBloque(input: BloqueInput, idSeccion: number | null) {
  return {
    id_seccion: idSeccion,
    tipo: input.tipo,
    dia: input.dia,
    hora_inicio: aTime(input.horaInicio),
    hora_fin: aTime(input.horaFin),
    modalidad: input.modalidad,
    lugar: input.lugar,
    enlace: input.enlace,
    nota: input.nota,
    visible: input.visible,
  };
}

// ---------------------------------------------------------------------------
// Ayudantes de acceso
// ---------------------------------------------------------------------------

async function profesorOError(idUsuario: number): Promise<number> {
  const profesor = await idProfesorDe(idUsuario);
  if (!profesor) throw new SinVinculoError();
  return profesor.id;
}

/** Semanas del ciclo según las secciones del profesor (ver calendario-ciclo.service.ts). */
const calendarioDe = (idPeriodo: number, idProfesor: number | null): Promise<CalendarioCiclo> =>
  calendarioDelPeriodo(idPeriodo, idProfesor !== null ? { id_profesor: idProfesor } : null);

/** Sección del profesor en ese período por NRC; ajena o inexistente -> 404. */
async function seccionPropia(idProfesor: number, idPeriodo: number, nrc: string): Promise<number> {
  const s = await prisma.seccion.findFirst({
    where: { nrc, id_periodo: idPeriodo, id_profesor: idProfesor },
    select: { id_seccion: true },
  });
  if (!s) throw new NoEncontradoError("No encontramos esa sección entre las tuyas de este ciclo");
  return s.id_seccion;
}

function exigirActivo(p: Pick<periodo, "activo">): void {
  if (!p.activo) throw new CicloSoloLecturaError();
}

/** Las semanas válidas se validan contra el calendario real del ciclo. */
async function validarEvaluacionEn(body: unknown, idPeriodo: number, idProfesor: number): Promise<EvaluacionInput> {
  const { semanas } = await calendarioDe(idPeriodo, idProfesor);
  return validarEvaluacion(body, semanas);
}

const ordenarBloques = (a: BloquePersonalDTO, b: BloquePersonalDTO) =>
  indiceDia(a.dia) - indiceDia(b.dia) || aMinutos(a.horaInicio) - aMinutos(b.horaInicio);

const ordenarEvaluaciones = (a: EvaluacionDTO, b: EvaluacionDTO) =>
  a.semana - b.semana || indiceDia(a.dia) - indiceDia(b.dia);

const INCLUDE_SECCION = { seccion: { select: { nrc: true, codigo_curso_banner: true } } } as const;
const INCLUDE_NRC = { seccion: { select: { nrc: true } } } as const;

/** NRC del bloque -> id_seccion propia de ese período (o null = todos los grupos). */
async function grupoDelBloque(idProfesor: number, idPeriodo: number, nrc: string | null): Promise<number | null> {
  return nrc === null ? null : seccionPropia(idProfesor, idPeriodo, nrc);
}

// ---------------------------------------------------------------------------
// Lectura
// ---------------------------------------------------------------------------

/** GET /docencia/agenda: todo lo que la pantalla necesita, en una sola ida. */
export async function obtenerAgenda(idUsuario: number, codigoPeriodo?: string): Promise<AgendaDocencia> {
  const profesor = await idProfesorDe(idUsuario);
  const periodo = await resolveTeachingPeriod(codigoPeriodo, profesor?.id ?? null);
  const calendario = await calendarioDe(periodo.id_periodo, profesor?.id ?? null);

  if (!profesor) {
    return { vinculado: false, soloLectura: !periodo.activo, calendario, bloques: [], evaluaciones: [], cicloAnterior: null };
  }

  const [bloques, evaluaciones, anterior] = await Promise.all([
    prisma.bloque_personal.findMany({
      where: { id_profesor: profesor.id, id_periodo: periodo.id_periodo },
      include: INCLUDE_NRC,
    }),
    prisma.evaluacion.findMany({
      where: { seccion: { id_profesor: profesor.id, id_periodo: periodo.id_periodo } },
      include: INCLUDE_SECCION,
    }),
    // El ciclo anterior más reciente donde dejó bloques. codigo es
    // "AAAACC" de largo fijo: comparar el texto es comparar fechas.
    prisma.periodo.findFirst({
      where: {
        codigo: { lt: periodo.codigo },
        bloque_personal: { some: { id_profesor: profesor.id } },
      },
      orderBy: { codigo: "desc" },
      include: { _count: { select: { bloque_personal: { where: { id_profesor: profesor.id } } } } },
    }),
  ]);

  return {
    vinculado: true,
    soloLectura: !periodo.activo,
    calendario,
    bloques: bloques.map(aBloqueDTO).sort(ordenarBloques),
    evaluaciones: evaluaciones.map(aEvaluacionDTO).sort(ordenarEvaluaciones),
    cicloAnterior: anterior
      ? { codigo: anterior.codigo, nombre: anterior.nombre, bloques: anterior._count.bloque_personal }
      : null,
  };
}

// ---------------------------------------------------------------------------
// Bloques propios
// ---------------------------------------------------------------------------

export async function crearBloque(idUsuario: number, codigoPeriodo: string | undefined, body: unknown) {
  const input = validarBloque(body);
  const idProfesor = await profesorOError(idUsuario);
  // resolvePeriod solo acepta períodos ACTIVOS: escribir en uno
  // finalizado responde 400 antes de tocar la BD.
  const periodo = await resolvePeriod(codigoPeriodo);
  // Un grupo ajeno (o de otro ciclo) responde 404, igual que en evaluaciones.
  const idSeccion = await grupoDelBloque(idProfesor, periodo.id_periodo, input.nrc);
  const creado = await prisma.bloque_personal.create({
    data: { ...datosBloque(input, idSeccion), id_profesor: idProfesor, id_periodo: periodo.id_periodo },
    include: INCLUDE_NRC,
  });
  return aBloqueDTO(creado);
}

/** Bloque del profesor (con su período) o 404. */
async function bloquePropio(idProfesor: number, idBloque: number) {
  const b = await prisma.bloque_personal.findFirst({
    where: { id_bloque: idBloque, id_profesor: idProfesor },
    include: { periodo: { select: { activo: true } } },
  });
  if (!b) throw new NoEncontradoError("No encontramos ese bloque");
  return b;
}

export async function actualizarBloque(idUsuario: number, idBloque: number, body: unknown) {
  const input = validarBloque(body);
  const idProfesor = await profesorOError(idUsuario);
  const actual = await bloquePropio(idProfesor, idBloque);
  exigirActivo(actual.periodo);
  const idSeccion = await grupoDelBloque(idProfesor, actual.id_periodo, input.nrc);
  const actualizado = await prisma.bloque_personal.update({
    where: { id_bloque: idBloque },
    data: { ...datosBloque(input, idSeccion), actualizado_en: new Date() },
    include: INCLUDE_NRC,
  });
  return aBloqueDTO(actualizado);
}

export async function eliminarBloque(idUsuario: number, idBloque: number): Promise<void> {
  const idProfesor = await profesorOError(idUsuario);
  exigirActivo((await bloquePropio(idProfesor, idBloque)).periodo);
  await prisma.bloque_personal.delete({ where: { id_bloque: idBloque } });
}

/**
 * Copia al ciclo indicado los bloques del último ciclo anterior que tenga.
 * Idempotente: un bloque igual (mismo día y horas) no se duplica, así que
 * tocar dos veces "Copiar" no ensucia la semana.
 */
export async function copiarBloquesCicloAnterior(idUsuario: number, codigoPeriodo: string | undefined) {
  const idProfesor = await profesorOError(idUsuario);
  const destino = await resolvePeriod(codigoPeriodo);

  // codigo es "AAAACC" de largo fijo: comparar el texto es comparar fechas.
  const origen = await prisma.periodo.findFirst({
    where: {
      codigo: { lt: destino.codigo },
      bloque_personal: { some: { id_profesor: idProfesor } },
    },
    orderBy: { codigo: "desc" },
  });
  if (!origen) {
    throw new NoEncontradoError("No hay bloques de un ciclo anterior para copiar");
  }

  const [delOrigen, actuales, seccionesDestino] = await Promise.all([
    prisma.bloque_personal.findMany({
      where: { id_profesor: idProfesor, id_periodo: origen.id_periodo },
      include: { seccion: { select: { codigo_curso_banner: true, numero_seccion: true } } },
    }),
    prisma.bloque_personal.findMany({ where: { id_profesor: idProfesor, id_periodo: destino.id_periodo } }),
    prisma.seccion.findMany({
      where: { id_profesor: idProfesor, id_periodo: destino.id_periodo },
      select: { id_seccion: true, codigo_curso_banner: true, numero_seccion: true },
    }),
  ]);
  const clave = (b: bloque_personal) => `${b.dia}|${formatHora(b.hora_inicio)}|${formatHora(b.hora_fin)}`;
  const yaEstan = new Set(actuales.map(clave));
  const nuevos = delOrigen.filter((b) => !yaEstan.has(clave(b)));

  // Los NRC cambian de un ciclo a otro: el grupo se busca por curso + número
  // de grupo y, si no está, por curso. Si el curso ya no lo da, el bloque se
  // copia PRIVADO y sin grupo: mejor que aparezca en el grupo equivocado.
  const grupoEnDestino = (s: { codigo_curso_banner: string; numero_seccion: string }) =>
    seccionesDestino.find((d) => d.codigo_curso_banner === s.codigo_curso_banner && d.numero_seccion === s.numero_seccion) ??
    seccionesDestino.find((d) => d.codigo_curso_banner === s.codigo_curso_banner) ??
    null;

  await prisma.bloque_personal.createMany({
    data: nuevos.map((b) => {
      const grupo = b.seccion ? grupoEnDestino(b.seccion) : null;
      const perdioSuGrupo = b.seccion !== null && grupo === null;
      return {
        id_profesor: idProfesor,
        id_periodo: destino.id_periodo,
        id_seccion: grupo?.id_seccion ?? null,
        tipo: b.tipo,
        dia: b.dia,
        hora_inicio: b.hora_inicio,
        hora_fin: b.hora_fin,
        modalidad: b.modalidad,
        lugar: b.lugar,
        enlace: b.enlace,
        nota: b.nota,
        visible: perdioSuGrupo ? false : b.visible,
      };
    }),
  });
  return { copiados: nuevos.length, desde: { codigo: origen.codigo, nombre: origen.nombre } };
}

// ---------------------------------------------------------------------------
// Evaluaciones
// ---------------------------------------------------------------------------

export async function crearEvaluacion(idUsuario: number, codigoPeriodo: string | undefined, body: unknown) {
  const idProfesor = await profesorOError(idUsuario);
  const periodo = await resolvePeriod(codigoPeriodo);
  const input = await validarEvaluacionEn(body, periodo.id_periodo, idProfesor);
  const idSeccion = await seccionPropia(idProfesor, periodo.id_periodo, input.nrc);
  const creada = await prisma.evaluacion.create({
    data: {
      id_seccion: idSeccion,
      tipo: input.tipo,
      semana: input.semana,
      dia: input.dia,
      titulo: input.titulo,
      visible: input.visible,
    },
    include: INCLUDE_SECCION,
  });
  return aEvaluacionDTO(creada);
}

/** Evaluación de una sección del profesor (con el período) o 404. */
async function evaluacionPropia(idProfesor: number, idEvaluacion: number) {
  const e = await prisma.evaluacion.findFirst({
    where: { id_evaluacion: idEvaluacion, seccion: { id_profesor: idProfesor } },
    include: { seccion: { select: { id_periodo: true, periodo: { select: { activo: true } } } } },
  });
  if (!e) throw new NoEncontradoError("No encontramos esa evaluación");
  return e;
}

export async function actualizarEvaluacion(idUsuario: number, idEvaluacion: number, body: unknown) {
  const idProfesor = await profesorOError(idUsuario);
  const actual = await evaluacionPropia(idProfesor, idEvaluacion);
  exigirActivo(actual.seccion.periodo);
  const input = await validarEvaluacionEn(body, actual.seccion.id_periodo, idProfesor);
  // Puede moverse a otra sección, pero solo a una suya del MISMO ciclo.
  const idSeccion = await seccionPropia(idProfesor, actual.seccion.id_periodo, input.nrc);
  const actualizada = await prisma.evaluacion.update({
    where: { id_evaluacion: idEvaluacion },
    data: {
      id_seccion: idSeccion,
      tipo: input.tipo,
      semana: input.semana,
      dia: input.dia,
      titulo: input.titulo,
      visible: input.visible,
      actualizado_en: new Date(),
    },
    include: INCLUDE_SECCION,
  });
  return aEvaluacionDTO(actualizada);
}

export async function eliminarEvaluacion(idUsuario: number, idEvaluacion: number): Promise<void> {
  const idProfesor = await profesorOError(idUsuario);
  exigirActivo((await evaluacionPropia(idProfesor, idEvaluacion)).seccion.periodo);
  await prisma.evaluacion.delete({ where: { id_evaluacion: idEvaluacion } });
}

export { ValidacionError };
