/**
 * Configuración del restablecimiento de contraseña. Función pura sobre un
 * objeto env: no lee process.env y nunca lanza. Si algo falta o es
 * inválido, el campo queda null/undefined y `problems` explica por qué
 * (solo nombres de variables, nunca valores), para que la app arranque igual
 * con la feature deshabilitada.
 */

export type ConfigEnv = Readonly<Record<string, string | undefined>>;

export interface PasswordResetConfig {
  /** Origen del frontend sin barra final, o null si falta/es inválido. */
  appBaseUrl: string | null;
  /** Cantidad de proxies de confianza para `trust proxy`; undefined = no se activa. */
  trustProxyHops: number | undefined;
  problems: string[];
}

const LOCAL_HTTP_HOSTS = new Set(["localhost"]);

function readAppBaseUrl(raw: unknown, problems: string[]): string | null {
  if (typeof raw !== "string" || raw.trim() === "") {
    problems.push("APP_BASE_URL no está definida");
    return null;
  }

  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    problems.push("APP_BASE_URL no es una URL válida");
    return null;
  }

  const isLocalHttp = url.protocol === "http:" && LOCAL_HTTP_HOSTS.has(url.hostname);
  if (url.protocol !== "https:" && !isLocalHttp) {
    problems.push("APP_BASE_URL debe usar https:// (http:// solo para localhost)");
    return null;
  }
  if (url.username !== "" || url.password !== "") {
    problems.push("APP_BASE_URL no debe incluir usuario ni contraseña");
    return null;
  }
  if (url.pathname !== "/" || url.search !== "" || url.hash !== "") {
    problems.push("APP_BASE_URL debe ser solo el origen (sin ruta, query ni #)");
    return null;
  }
  // origin = esquema://host[:puerto], sin barra final.
  return url.origin;
}

/**
 * TRUST_PROXY acepta SOLO un entero ≥ 1: cuántos proxies hay entre internet
 * y Node. `trust proxy: true` confiaría en todo X-Forwarded-For, y
 * cualquiera podría inventarse una IP por request y evadir el rate limit.
 */
function readTrustProxyHops(raw: unknown, problems: string[]): number | undefined {
  if (raw === undefined || (typeof raw === "string" && raw.trim() === "")) return undefined;
  const value = typeof raw === "string" ? raw.trim() : "";
  if (!/^[0-9]+$/.test(value) || Number(value) < 1 || !Number.isSafeInteger(Number(value))) {
    problems.push(
      "TRUST_PROXY debe ser un entero ≥ 1 (cantidad de proxies); no se activa trust proxy"
    );
    return undefined;
  }
  return Number(value);
}

export function readPasswordResetConfig(env: ConfigEnv): PasswordResetConfig {
  const problems: string[] = [];
  try {
    const appBaseUrl = readAppBaseUrl(env.APP_BASE_URL, problems);
    const trustProxyHops = readTrustProxyHops(env.TRUST_PROXY, problems);
    return { appBaseUrl, trustProxyHops, problems };
  } catch {
    return {
      appBaseUrl: null,
      trustProxyHops: undefined,
      problems: [...problems, "No se pudo leer la configuración de restablecimiento"],
    };
  }
}
