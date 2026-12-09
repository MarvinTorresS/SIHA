/**
 * Contrato para obtener el nombre de una persona a partir de su
 * identificación. El registro depende de ESTA interfaz, nunca de un
 * proveedor concreto (inversión de dependencias): cambiar GoMeta por otro
 * servicio, o agregarle caché, no toca ni la ruta ni el frontend.
 */

/** Nombre normalizado, listo para mostrar ("Marvin Jafeth Torres Sequeira"). */
export interface PersonName {
  fullName: string;
  firstNames: string;
  lastNames: string;
}

/**
 * Tres resultados distintos a propósito: "no existe" y "no se pudo
 * consultar" piden mensajes diferentes al usuario, y solo el primero se
 * puede guardar en caché (el segundo se reintenta).
 */
export type LookupResult =
  | { status: "found"; person: PersonName }
  | { status: "not_found" }
  | { status: "unavailable" };

export interface IdentityProvider {
  /** Recibe una identificación YA normalizada (ver auth/identification.ts). */
  lookup(identification: string): Promise<LookupResult>;
}
