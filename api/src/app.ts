import express from "express";
import cors from "cors";
import cursoRoutes from "./routes/curso.routes";
import mallaRoutes from "./routes/malla.routes";
import prerrequisitoRoutes from "./routes/prerrequisito.routes";
import horarioRoutes from "./routes/horario.routes";
import periodoRoutes from "./routes/periodo.routes";
import { notFoundHandler, globalErrorHandler } from "./middleware/errorHandler";
import { estudianteRouter } from "./routes/estudiante.routes"; // ajusta la ruta real
import { createAuthRouter } from "./routes/auth.routes";
import { prisma } from "./db";
import { readPasswordResetConfig, type ConfigEnv } from "./config/passwordResetConfig";
import { createEmailSender } from "./notifications/emailConfig";
import type { EmailSender } from "./notifications/emailSender";
import {
  createPasswordResetService,
  type PasswordResetService,
  type ServiceLogger,
} from "./services/passwordReset.service";

/** Dependencias inyectables (para tests). Todo es opcional. */
export interface AppDeps {
  /** undefined → se arma con createEmailSender(env); null → correo deshabilitado. */
  emailSender?: EmailSender | null;
  now?: () => Date;
  /** Variables de configuración; por defecto process.env. */
  env?: ConfigEnv;
  logger?: ServiceLogger;
  /** Recibe cada tarea en segundo plano (envío de correos), para que los tests la esperen. */
  onBackgroundTask?: (task: Promise<void>) => void;
}

interface PasswordResetSetup {
  service: PasswordResetService | null;
  trustProxyHops: number | undefined;
}

/**
 * Arma el servicio de restablecimiento sin tumbar la app: si falta el
 * sender o APP_BASE_URL, el servicio queda null (las rutas responden 503)
 * y se loguea UNA línea con los nombres de lo que falta.
 */
function setupPasswordReset(deps: AppDeps, env: ConfigEnv, logger: ServiceLogger): PasswordResetSetup {
  const config = readPasswordResetConfig(env);
  const disabledBecause: string[] = config.problems.filter((p) => p.includes("APP_BASE_URL"));
  for (const problem of config.problems.filter((p) => p.includes("TRUST_PROXY"))) {
    logger.warn(`[config] ${problem}`);
  }

  let sender: EmailSender | null;
  if (deps.emailSender !== undefined) {
    sender = deps.emailSender;
    if (sender === null) disabledBecause.push("no hay EmailSender configurado");
  } else {
    const emailSetup = createEmailSender(env);
    sender = emailSetup.sender;
    disabledBecause.push(...emailSetup.problems);
    if (sender === null && emailSetup.problems.length === 0) {
      disabledBecause.push('EMAIL_TRANSPORT no está definida o es "disabled"');
    }
  }

  if ((env.EMAIL_TRANSPORT ?? "").trim().toLowerCase() === "smtp") {
    const allowlist = (env.EMAIL_ALLOWLIST ?? "").split(",").filter((e) => e.trim() !== "");
    if (allowlist.length === 0) {
      logger.warn("[correo] EMAIL_TRANSPORT=smtp con EMAIL_ALLOWLIST vacía: se rechazará todo envío");
    }
  }

  if (sender === null || config.appBaseUrl === null) {
    logger.warn(
      `[restablecimiento] Deshabilitado, las rutas responden 503: ${disabledBecause.join("; ")}`
    );
    return { service: null, trustProxyHops: config.trustProxyHops };
  }

  return {
    service: createPasswordResetService({
      prisma,
      emailSender: sender,
      appBaseUrl: config.appBaseUrl,
      now: deps.now,
      logger,
    }),
    trustProxyHops: config.trustProxyHops,
  };
}

export function createApp(deps: AppDeps = {}) {
  const app = express();
  const env = deps.env ?? process.env;
  const logger = deps.logger ?? console;
  const passwordReset = setupPasswordReset(deps, env, logger);

  // Detrás de un proxy, req.ip es la IP del proxy y el rate limit pondría a
  // todos los clientes en el mismo balde. Con N saltos, Express toma la IP
  // del cliente de X-Forwarded-For confiando solo en los N proxies propios.
  if (passwordReset.trustProxyHops !== undefined) {
    app.set("trust proxy", passwordReset.trustProxyHops);
  }

  const allowedOrigins = (process.env.ALLOWED_ORIGINS ?? "http://localhost:5173")
    .split(",")
    .map((origin) => origin.trim());

  app.use(
    cors({
      origin: allowedOrigins,
    })
  );
  app.use(express.json());

  app.use("/api/cursos", cursoRoutes);
  app.use("/api/mallas", mallaRoutes);
  app.use("/api/prerrequisitos", prerrequisitoRoutes);
  app.use("/api/horarios", horarioRoutes);
  app.use("/api/periodos", periodoRoutes);
  app.use("/api", estudianteRouter);
  app.use(
    "/api",
    createAuthRouter({
      passwordReset: passwordReset.service,
      logger,
      onBackgroundTask: deps.onBackgroundTask,
    })
  );


  // Igual que en index.ts: deben ir al final, después de todas las rutas.
  app.use(notFoundHandler);
  app.use(globalErrorHandler);

  return app;
}
