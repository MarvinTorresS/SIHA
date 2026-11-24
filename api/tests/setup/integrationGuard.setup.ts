import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { parse } from "dotenv";
import { checkDatabaseUrlIsLocal } from "../support/databaseGuard";

/**
 * Corre antes de cada archivo del proyecto "integration" (ver
 * vitest.config.ts), antes de que el test importe Prisma.
 *
 * Si DATABASE_URL no viene en el entorno, Prisma la toma de api/.env (que
 * apunta a PRODUCCIÓN), así que se revisa la misma URL que usaría Prisma.
 * El archivo solo se lee, no se carga en process.env.
 */
function effectiveDatabaseUrl(): string | undefined {
  if (process.env.DATABASE_URL !== undefined) return process.env.DATABASE_URL;
  const envFile = path.resolve(__dirname, "..", "..", ".env");
  if (!existsSync(envFile)) return undefined;
  return parse(readFileSync(envFile)).DATABASE_URL;
}

const check = checkDatabaseUrlIsLocal(effectiveDatabaseUrl());

if (!check.safe) {
  throw new Error(
    [
      "",
      "TESTS DE INTEGRACIÓN ABORTADOS antes de tocar la base de datos:",
      `  ${check.reason}.`,
      "  Solo se permiten contra el Docker local (horarios-db). Pasá la URL solo en el comando, ej.:",
      '  DATABASE_URL="postgresql://<usuario>:<clave>@localhost:5432/sistema_horarios" npx vitest run --project integration',
      "",
    ].join("\n")
  );
}

// Fija la URL ya validada para que Prisma use exactamente esa.
process.env.DATABASE_URL = effectiveDatabaseUrl();
