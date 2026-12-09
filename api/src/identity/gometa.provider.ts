import type { IdentityProvider, LookupResult, PersonName } from "./identity-provider";

/**
 * Proveedor sobre GoMeta (https://apis.gometa.org/cedulas/), un servicio
 * gratuito que funciona como caché de la API de Hacienda.
 *
 * Limitaciones conocidas (documentadas por GoMeta):
 * - 20 consultas por IP cada 5 minutos. Como consulta el BACKEND, todos
 *   los usuarios comparten la IP del servidor: de ahí la caché y el
 *   límite propio en la ruta.
 * - Sin garantías de disponibilidad: cualquier falla se reporta como
 *   "unavailable" y el formulario sigue funcionando con el nombre a mano.
 *
 * La respuesta trae además la situación tributaria de la persona; aquí se
 * toma SOLO el nombre (minimización de datos) y lo demás se descarta.
 */
export class GoMetaIdentityProvider implements IdentityProvider {
  constructor(
    private readonly baseUrl = "https://apis.gometa.org/cedulas",
    private readonly timeoutMs = 5000
  ) {}

  async lookup(identification: string): Promise<LookupResult> {
    try {
      const res = await fetch(`${this.baseUrl}/${encodeURIComponent(identification)}`, {
        signal: AbortSignal.timeout(this.timeoutMs),
        headers: { Accept: "application/json" },
      });
      if (!res.ok) return { status: "unavailable" };
      return parseGoMetaResponse(await res.json(), identification);
    } catch {
      // Red caída, timeout o JSON inválido: se trata igual que "no disponible".
      // No se registra la identificación en logs (dato personal).
      return { status: "unavailable" };
    }
  }
}

/** Forma mínima que se lee de la respuesta; el resto se ignora. */
interface GoMetaResponse {
  nombre?: unknown;
  results?: Array<{
    cedula?: unknown;
    firstname?: unknown;
    lastname?: unknown;
    guess_type?: unknown;
  }>;
}

/**
 * Interpreta la respuesta de GoMeta. Pura y exportada para probarla con
 * respuestas reales guardadas, sin red.
 */
export function parseGoMetaResponse(body: unknown, identification: string): LookupResult {
  const data = (body ?? {}) as GoMetaResponse;
  // La búsqueda por número podría devolver coincidencias parciales: solo
  // sirve la fila de ESA identificación, y solo de una persona física
  // (una cédula jurídica es una empresa, no alguien que se registra).
  const person = data.results?.find(
    (r) => r.cedula === identification && r.guess_type !== "JURIDICA"
  );
  if (!person || typeof person.firstname !== "string" || typeof person.lastname !== "string") {
    return { status: "not_found" };
  }

  const firstNames = toNameCase(person.firstname);
  const lastNames = toNameCase(person.lastname);
  const name: PersonName = { fullName: `${firstNames} ${lastNames}`, firstNames, lastNames };
  return { status: "found", person: name };
}

/** Partículas que en un nombre van en minúscula ("María de los Ángeles"). */
const PARTICLES = new Set(["de", "del", "la", "las", "los", "y", "e"]);

/**
 * "MARVIN JAFETH TORRES SEQUEIRA" -> "Marvin Jafeth Torres Sequeira".
 * Hacienda guarda los nombres en mayúsculas; mostrarlos así en el
 * formulario se lee como un grito.
 */
export function toNameCase(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .map((word, i) =>
      i > 0 && PARTICLES.has(word) ? word : word.charAt(0).toUpperCase() + word.slice(1)
    )
    .join(" ");
}
