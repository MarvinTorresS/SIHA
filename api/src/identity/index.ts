import type { IdentityProvider } from "./identity-provider";
import { CachedIdentityProvider } from "./cached.provider";
import { GoMetaIdentityProvider } from "./gometa.provider";

export type { IdentityProvider, LookupResult, PersonName } from "./identity-provider";

/**
 * Raíz de composición del módulo: el ÚNICO lugar que sabe que en
 * producción se usa GoMeta con caché. Las demás piezas solo conocen la
 * interfaz IdentityProvider.
 */
export function createDefaultIdentityProvider(): IdentityProvider {
  return new CachedIdentityProvider(new GoMetaIdentityProvider());
}
