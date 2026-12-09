import type { IdentityProvider, LookupResult } from "./identity-provider";

interface CacheOptions {
  /** Cuánto se guarda un "found" (un nombre casi nunca cambia). */
  foundTtlMs?: number;
  /** Cuánto se guarda un "not_found" (corto: la persona podría registrarse en Hacienda). */
  notFoundTtlMs?: number;
  /** Tope de entradas, para que la memoria no crezca sin límite. */
  maxEntries?: number;
  /** Reloj inyectable: las pruebas avanzan el tiempo sin esperar. */
  now?: () => number;
}

const HORA = 60 * 60 * 1000;

/**
 * Decorador: envuelve a CUALQUIER IdentityProvider y le agrega caché en
 * memoria, sin que el proveedor envuelto lo sepa (abierto/cerrado).
 *
 * "unavailable" NUNCA se guarda: una caída momentánea de GoMeta no debe
 * dejar una cédula "sin nombre" durante horas.
 *
 * Memoria del proceso, no BD: se pierde al reiniciar la API, y está bien
 * -- es una optimización, no un dato que haya que conservar.
 */
export class CachedIdentityProvider implements IdentityProvider {
  private readonly cache = new Map<string, { result: LookupResult; expiresAt: number }>();
  private readonly foundTtlMs: number;
  private readonly notFoundTtlMs: number;
  private readonly maxEntries: number;
  private readonly now: () => number;

  constructor(
    private readonly inner: IdentityProvider,
    options: CacheOptions = {}
  ) {
    this.foundTtlMs = options.foundTtlMs ?? 7 * 24 * HORA;
    this.notFoundTtlMs = options.notFoundTtlMs ?? HORA;
    this.maxEntries = options.maxEntries ?? 1000;
    this.now = options.now ?? Date.now;
  }

  async lookup(identification: string): Promise<LookupResult> {
    const hit = this.cache.get(identification);
    if (hit && hit.expiresAt > this.now()) return hit.result;
    this.cache.delete(identification);

    const result = await this.inner.lookup(identification);
    if (result.status !== "unavailable") this.store(identification, result);
    return result;
  }

  private store(identification: string, result: LookupResult): void {
    if (this.cache.size >= this.maxEntries) {
      // Un Map conserva el orden de inserción: la primera clave es la más vieja.
      const oldest = this.cache.keys().next().value;
      if (oldest !== undefined) this.cache.delete(oldest);
    }
    const ttl = result.status === "found" ? this.foundTtlMs : this.notFoundTtlMs;
    this.cache.set(identification, { result, expiresAt: this.now() + ttl });
  }
}
