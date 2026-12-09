import type { Prisma } from "@prisma/client";
import { prisma } from "../db";
import { calcularCalendario, type CalendarioCiclo } from "./docencia-reglas";

/**
 * Semanas de un ciclo, deducidas de las fechas que Banner trae en cada
 * sección (seccion.fecha_inicio / fecha_fin). La comparten la vista del
 * profesor y Mi Horario: los dos tienen que decir "semana 4" de la misma
 * forma, o un quiz de la semana 4 caería en fechas distintas en cada lado.
 *
 * `preferidas` acota a las secciones de quien mira (las que imparte o las
 * que lleva); si ninguna trae fechas, se usa todo el período.
 */
export async function calendarioDelPeriodo(
  idPeriodo: number,
  preferidas: Prisma.seccionWhereInput | null
): Promise<CalendarioCiclo> {
  const fechas = (filtro: Prisma.seccionWhereInput) =>
    prisma.seccion.findMany({
      where: { id_periodo: idPeriodo, fecha_inicio: { not: null }, ...filtro },
      select: { fecha_inicio: true, fecha_fin: true },
    });

  let filas = preferidas ? await fechas(preferidas) : [];
  if (filas.length === 0) filas = await fechas({});
  return calcularCalendario(
    filas.map((f) => f.fecha_inicio!),
    filas.flatMap((f) => (f.fecha_fin ? [f.fecha_fin] : []))
  );
}
