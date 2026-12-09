/**
 * Reglas puras de la planificación docente (bloques propios, evaluaciones
 * y semanas del ciclo). Sin Prisma ni Express: se prueban solas y el
 * servicio solo las llama (mismo patrón que frontend/src/lib/*.ts).
 */

export const DIAS_SEMANA = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"] as const;
export type DiaSemana = (typeof DIAS_SEMANA)[number];

export const TIPOS_BLOQUE = ["consulta", "reunion", "investigacion", "extension", "otro"] as const;
export type TipoBloque = (typeof TIPOS_BLOQUE)[number];

export const TIPOS_EVALUACION = ["quiz", "parcial", "final", "entrega", "exposicion", "otro"] as const;
export type TipoEvaluacion = (typeof TIPOS_EVALUACION)[number];

export const MODALIDADES = ["presencial", "virtual"] as const;
export type Modalidad = (typeof MODALIDADES)[number];

/** Duración de un ciclo cuando Banner no trae fechas de las secciones. */
export const SEMANAS_POR_DEFECTO = 16;
/** Mismo tope que ck_evaluacion_semana en V14. */
export const MAX_SEMANAS = 30;

/** Horario permitido para un bloque propio (el del campus, con margen). */
const HORA_MINIMA = 6 * 60;
const HORA_MAXIMA = 22 * 60;

/** Datos inválidos del cliente -> 400 con un mensaje que la pantalla puede mostrar. */
export class ValidacionError extends Error {}

export interface BloqueInput {
  /** NRC del grupo al que pertenece; null = todos los grupos del profesor (V15). */
  nrc: string | null;
  tipo: TipoBloque;
  dia: DiaSemana;
  horaInicio: string;
  horaFin: string;
  modalidad: Modalidad;
  lugar: string;
  enlace: string;
  nota: string;
  visible: boolean;
}

export interface EvaluacionInput {
  nrc: string;
  tipo: TipoEvaluacion;
  semana: number;
  dia: DiaSemana;
  titulo: string;
  visible: boolean;
}

// ---------------------------------------------------------------------------
// Ayudantes de validación: cada uno revisa UN campo y lanza ValidacionError
// con un mensaje en lenguaje de usuario.
// ---------------------------------------------------------------------------

function comoObjeto(body: unknown): Record<string, unknown> {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    throw new ValidacionError("El cuerpo de la petición debe ser un objeto JSON");
  }
  return body as Record<string, unknown>;
}

function unoDe<T extends string>(valor: unknown, opciones: readonly T[], campo: string): T {
  if (typeof valor === "string" && (opciones as readonly string[]).includes(valor)) return valor as T;
  throw new ValidacionError(`${campo} debe ser uno de: ${opciones.join(", ")}`);
}

function texto(valor: unknown, campo: string, maximo: number): string {
  if (valor === undefined || valor === null) return "";
  if (typeof valor !== "string") throw new ValidacionError(`${campo} debe ser texto`);
  const limpio = valor.trim();
  if (limpio.length > maximo) throw new ValidacionError(`${campo} admite como máximo ${maximo} caracteres`);
  return limpio;
}

function booleano(valor: unknown, campo: string, porDefecto: boolean): boolean {
  if (valor === undefined) return porDefecto;
  if (typeof valor !== "boolean") throw new ValidacionError(`${campo} debe ser true o false`);
  return valor;
}

/** "HH:MM" (24 h) -> minutos desde medianoche. */
export function aMinutos(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

function hora(valor: unknown, campo: string): string {
  if (typeof valor !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(valor)) {
    throw new ValidacionError(`${campo} debe tener el formato HH:MM`);
  }
  return valor;
}

/**
 * Solo http(s). El enlace se muestra como <a href> a los estudiantes:
 * aceptar "javascript:..." sería abrirle la puerta a un XSS almacenado.
 */
function enlaceSeguro(valor: string): string {
  if (valor === "") return "";
  let url: URL;
  try {
    url = new URL(valor);
  } catch {
    throw new ValidacionError("El enlace debe ser una dirección web completa (https://...)");
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new ValidacionError("El enlace debe empezar con https:// o http://");
  }
  return url.toString();
}

/** Valida y normaliza el cuerpo de POST/PUT /docencia/bloques. */
export function validarBloque(body: unknown): BloqueInput {
  const b = comoObjeto(body);
  const horaInicio = hora(b.horaInicio, "horaInicio");
  const horaFin = hora(b.horaFin, "horaFin");
  if (aMinutos(horaFin) <= aMinutos(horaInicio)) {
    throw new ValidacionError("La hora de fin tiene que ser después de la de inicio");
  }
  if (aMinutos(horaInicio) < HORA_MINIMA || aMinutos(horaFin) > HORA_MAXIMA) {
    throw new ValidacionError("El bloque tiene que estar entre las 06:00 y las 22:00");
  }

  const modalidad = b.modalidad === undefined ? "presencial" : unoDe(b.modalidad, MODALIDADES, "modalidad");
  const lugar = texto(b.lugar, "lugar", 120);
  const enlace = enlaceSeguro(texto(b.enlace, "enlace", 500));

  // Ausente, null o vacío = "todos mis grupos" (así se comportaba V14).
  const nrc = texto(b.nrc, "nrc", 10);

  return {
    nrc: nrc === "" ? null : nrc,
    tipo: unoDe(b.tipo, TIPOS_BLOQUE, "tipo"),
    dia: unoDe(b.dia, DIAS_SEMANA, "dia"),
    horaInicio,
    horaFin,
    modalidad,
    // Un solo dato de ubicación según la modalidad: si el profesor cambió
    // de presencial a virtual, el aula vieja no debe quedar escondida.
    lugar: modalidad === "presencial" ? lugar : "",
    enlace: modalidad === "virtual" ? enlace : "",
    nota: texto(b.nota, "nota", 200),
    visible: booleano(b.visible, "visible", true),
  };
}

/** Valida y normaliza el cuerpo de POST/PUT /docencia/evaluaciones. */
export function validarEvaluacion(body: unknown, totalSemanas: number): EvaluacionInput {
  const b = comoObjeto(body);
  const nrc = texto(b.nrc, "nrc", 10);
  if (nrc === "") throw new ValidacionError("Elegí la sección de la evaluación");

  const semana = b.semana;
  if (typeof semana !== "number" || !Number.isInteger(semana) || semana < 1 || semana > totalSemanas) {
    throw new ValidacionError(`La semana debe estar entre 1 y ${totalSemanas}`);
  }

  return {
    nrc,
    tipo: unoDe(b.tipo, TIPOS_EVALUACION, "tipo"),
    semana,
    dia: unoDe(b.dia, DIAS_SEMANA, "dia"),
    titulo: texto(b.titulo, "titulo", 120),
    visible: booleano(b.visible, "visible", true),
  };
}

// ---------------------------------------------------------------------------
// Semanas del ciclo
// ---------------------------------------------------------------------------

export interface CalendarioCiclo {
  /** Lunes de la semana 1 ("YYYY-MM-DD"), o null si Banner no trae fechas. */
  inicio: string | null;
  /** Cuántas semanas tiene el ciclo (16 si no se sabe). */
  semanas: number;
}

const DIA_MS = 24 * 60 * 60 * 1000;

/** Lunes (UTC) de la semana que contiene la fecha. */
function lunesDe(fecha: Date): Date {
  const d = new Date(Date.UTC(fecha.getUTCFullYear(), fecha.getUTCMonth(), fecha.getUTCDate()));
  const desdeLunes = (d.getUTCDay() + 6) % 7; // domingo=6, lunes=0
  return new Date(d.getTime() - desdeLunes * DIA_MS);
}

/**
 * Deduce las semanas del ciclo de las fechas de Banner (seccion.fecha_inicio
 * y fecha_fin, tipo DATE). El ciclo arranca el lunes de la primera clase y
 * dura hasta la última fecha de fin. Así nadie tiene que cargar un
 * calendario académico a mano (Tesler: la complejidad la absorbe SIHA).
 */
export function calcularCalendario(inicios: Date[], fines: Date[]): CalendarioCiclo {
  if (inicios.length === 0) return { inicio: null, semanas: SEMANAS_POR_DEFECTO };

  const lunes = lunesDe(new Date(Math.min(...inicios.map((d) => d.getTime()))));
  const inicio = lunes.toISOString().slice(0, 10);
  if (fines.length === 0) return { inicio, semanas: SEMANAS_POR_DEFECTO };

  const ultimo = Math.max(...fines.map((d) => d.getTime()));
  const semanas = Math.ceil((ultimo - lunes.getTime() + DIA_MS) / (7 * DIA_MS));
  // Fechas raras (fin antes que inicio, o un año entero): mejor el valor
  // típico que una barra de 0 o de 52 semanas.
  if (semanas < 1 || semanas > MAX_SEMANAS) return { inicio, semanas: SEMANAS_POR_DEFECTO };
  return { inicio, semanas };
}
