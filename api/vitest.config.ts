import { defineConfig } from "vitest/config";

const INTEGRATION_TESTS = "tests/**/*.integration.test.ts";

export default defineConfig({
  test: {
    environment: "node",
    // Los tests de integracion hablan con PostgreSQL real, asi que
    // corren en serie (no en paralelo) para evitar que dos tests
    // choquen al usar la misma conexion/pool de Prisma al mismo tiempo.
    fileParallelism: false,
    projects: [
      {
        // Sin BD ni red: no pasan por el guard.
        extends: true,
        test: {
          name: "unit",
          include: ["tests/**/*.test.ts", "src/**/*.test.ts"],
          exclude: ["**/node_modules/**", "dist/**", INTEGRATION_TESTS],
        },
      },
      {
        // Tocan la BD: el setup aborta si DATABASE_URL no es localhost.
        extends: true,
        test: {
          name: "integration",
          include: [INTEGRATION_TESTS],
          setupFiles: ["tests/setup/integrationGuard.setup.ts"],
        },
      },
    ],
  },
});
