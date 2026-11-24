/**
 * Guard de los tests de integración: solo se permite correrlos contra una
 * PostgreSQL local (el contenedor horarios-db). api/.env apunta a
 * PRODUCCIÓN, y un test que crea/borra estudiantes ahí sería un incidente.
 *
 * Función pura: recibe la URL, no lee entorno ni archivos. Los mensajes
 * pueden nombrar el host, pero nunca usuario ni contraseña.
 */

export type DatabaseUrlCheck = { safe: true; host: string } | { safe: false; reason: string };

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1"]);

export function checkDatabaseUrlIsLocal(url: string | undefined): DatabaseUrlCheck {
  if (url === undefined || url.trim() === "") {
    return { safe: false, reason: "DATABASE_URL no está definida" };
  }

  let parsed: URL;
  try {
    parsed = new URL(url.trim());
  } catch {
    return { safe: false, reason: "DATABASE_URL no es una URL válida" };
  }

  if (parsed.protocol !== "postgresql:" && parsed.protocol !== "postgres:") {
    return { safe: false, reason: "DATABASE_URL no es una URL postgresql://" };
  }

  // ?host=... en la query reemplaza al host de la URL en Prisma/libpq.
  if (parsed.searchParams.has("host")) {
    return { safe: false, reason: "DATABASE_URL trae un parámetro ?host=, que puede redirigir la conexión" };
  }

  const host = parsed.hostname.toLowerCase();
  if (!LOCAL_HOSTS.has(host)) {
    return { safe: false, reason: `el host de DATABASE_URL es "${host || "(vacío)"}", no localhost/127.0.0.1` };
  }

  return { safe: true, host };
}
