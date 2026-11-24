import { describe, it, expect, afterAll } from "vitest";
import request from "supertest";
import jwt from "jsonwebtoken";
import { createApp, type AppDeps } from "../src/app";
import { prisma } from "../src/db";
import type { EmailMessage, EmailSender } from "../src/notifications/emailSender";
import { hashResetToken } from "../src/services/passwordResetToken";

/**
 * Tests de integración del restablecimiento de contraseña, contra el
 * Docker local (el guard de tests/setup aborta si no es localhost).
 *
 * - Sender falso que captura los correos (nunca SMTP real).
 * - Reloj inyectable para expirar tokens sin esperar.
 * - Cada escenario usa su propio estudiante con carnet de prefijo único,
 *   creado por POST /auth/registro y borrado en afterAll (las filas de
 *   password_reset_token caen por ON DELETE CASCADE).
 * - No depende del período activo ni de ningún dato del fixture salvo la
 *   carrera "isi".
 */

const PREFIX = `PRT${Date.now().toString(36).slice(-7)}`; // carnet VarChar(20)
const OLD_PASSWORD = "clave-vieja-123";
const NEW_PASSWORD = "clave-nueva-456";
const FORGOT_MESSAGE = "Si el correo está registrado, te enviamos un enlace para restablecer tu contraseña.";
const INVALID_LINK = "El enlace no es válido o expiró. Solicitá uno nuevo.";
const UNAVAILABLE = "El restablecimiento de contraseña no está disponible por ahora.";

class CapturingSender implements EmailSender {
  readonly sent: EmailMessage[] = [];
  async send(message: EmailMessage): Promise<void> {
    this.sent.push(message);
  }
  /** Token del último correo de restablecimiento enviado a `to`. */
  lastTokenFor(to: string): string {
    const mail = [...this.sent].reverse().find((m) => m.to === to && m.text.includes("#token="));
    const match = mail?.text.match(/#token=([A-Za-z0-9_-]+)/);
    if (!match) throw new Error(`No hay correo de restablecimiento para ${to}`);
    return match[1];
  }
  countTo(to: string): number {
    return this.sent.filter((m) => m.to === to).length;
  }
}

function makeHarness(overrides: Partial<AppDeps> = {}) {
  const sender = new CapturingSender();
  const logs: string[] = [];
  const tasks: Promise<void>[] = [];
  let clock = new Date();
  const logger = {
    info: (m: string) => logs.push(m),
    warn: (m: string) => logs.push(m),
    error: (m: string) => logs.push(m),
  };
  const app = createApp({
    emailSender: sender,
    now: () => clock,
    env: { APP_BASE_URL: "http://localhost:5173" },
    logger,
    onBackgroundTask: (t) => tasks.push(t),
    ...overrides,
  });
  return {
    app,
    sender,
    logs,
    /** Espera a que terminen las solicitudes disparadas sin await. */
    flush: async () => {
      await Promise.all(tasks.splice(0));
    },
    advanceMinutes: (minutes: number) => {
      clock = new Date(clock.getTime() + minutes * 60_000);
    },
  };
}

const h = makeHarness();
let seq = 0;
const tokensSeen: string[] = [];

async function registerStudent(): Promise<{ carnet: string; correo: string; token: string; id: number }> {
  seq += 1;
  const carnet = `${PREFIX}-${seq}`;
  const correo = `${carnet.toLowerCase()}@test.una.ac.cr`;
  const res = await request(h.app).post("/api/auth/registro").send({
    carnet,
    nombre: "Estudiante De Prueba",
    correo,
    password: OLD_PASSWORD,
    carreraSigla: "isi",
  });
  expect(res.status).toBe(201);
  const row = await prisma.estudiante.findUniqueOrThrow({ where: { carnet } });
  return { carnet, correo, token: res.body.token, id: row.id_estudiante };
}

async function forgot(correo: unknown, app = h.app) {
  return request(app).post("/api/auth/password/forgot").send({ correo });
}

async function requestToken(correo: string): Promise<string> {
  const res = await forgot(correo);
  expect(res.status).toBe(202);
  await h.flush();
  const token = h.sender.lastTokenFor(correo);
  tokensSeen.push(token);
  return token;
}

function reset(token: unknown, password: unknown, app = h.app) {
  return request(app).post("/api/auth/password/reset").send({ token, password });
}

function loginStatus(carnet: string, password: string) {
  return request(h.app)
    .post("/api/auth/login")
    .send({ carnet, password })
    .then((r) => r.status);
}

afterAll(async () => {
  await prisma.estudiante.deleteMany({ where: { carnet: { startsWith: PREFIX } } });
});

describe("POST /api/auth/password/forgot", () => {
  it("correo inexistente y existente: mismo status y body; solo el existente recibe correo", async () => {
    const est = await registerStudent();
    const inexistente = `${PREFIX.toLowerCase()}-nadie@test.una.ac.cr`;

    const resNo = await forgot(inexistente);
    await h.flush();
    const resSi = await forgot(est.correo);
    await h.flush();

    expect(resNo.status).toBe(202);
    expect(resSi.status).toBe(202);
    expect(resNo.body).toEqual({ message: FORGOT_MESSAGE });
    expect(resSi.body).toEqual(resNo.body);
    expect(h.sender.countTo(inexistente)).toBe(0);
    expect(h.sender.countTo(est.correo)).toBe(1);
  });

  it("guarda 1 fila con el hash (64 hex) y nunca el token en claro", async () => {
    const est = await registerStudent();
    const token = await requestToken(est.correo);

    const rows = await prisma.password_reset_token.findMany({ where: { id_estudiante: est.id } });
    expect(rows).toHaveLength(1);
    expect(rows[0].token_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(rows[0].token_hash).not.toBe(token);
    expect(rows[0].token_hash).toBe(hashResetToken(token));
    expect(rows[0].usado_en).toBeNull();

    const plain = await prisma.password_reset_token.count({ where: { token_hash: token } });
    expect(plain).toBe(0);
  });

  it("busca el correo sin distinguir mayúsculas ni espacios", async () => {
    const est = await registerStudent();
    const res = await forgot(`  ${est.correo.toUpperCase()}  `);
    await h.flush();
    expect(res.status).toBe(202);
    expect(h.sender.countTo(est.correo)).toBe(1);
  });

  it("400 si falta el correo o no es string; Cache-Control: no-store", async () => {
    const missing = await request(h.app).post("/api/auth/password/forgot").send({});
    const notString = await forgot(123);
    expect(missing.status).toBe(400);
    expect(notString.status).toBe(400);

    const ok = await forgot(`${PREFIX.toLowerCase()}-x@test.una.ac.cr`);
    expect(ok.headers["cache-control"]).toBe("no-store");
    await h.flush();
  });

  it("la 4.ª solicitud en una hora no crea fila ni envía", async () => {
    const est = await registerStudent();
    for (let i = 0; i < 3; i++) await requestToken(est.correo);
    expect(await prisma.password_reset_token.count({ where: { id_estudiante: est.id } })).toBe(3);
    expect(h.sender.countTo(est.correo)).toBe(3);

    const fourth = await forgot(est.correo);
    await h.flush();
    expect(fourth.status).toBe(202);
    expect(fourth.body).toEqual({ message: FORGOT_MESSAGE });
    expect(await prisma.password_reset_token.count({ where: { id_estudiante: est.id } })).toBe(3);
    expect(h.sender.countTo(est.correo)).toBe(3);
  });

  it("una solicitud nueva invalida el token anterior", async () => {
    const est = await registerStudent();
    const first = await requestToken(est.correo);
    const second = await requestToken(est.correo);
    expect(first).not.toBe(second);

    const resFirst = await reset(first, NEW_PASSWORD);
    expect(resFirst.status).toBe(400);
    expect(resFirst.body).toEqual({ error: INVALID_LINK });

    const resSecond = await reset(second, NEW_PASSWORD);
    expect(resSecond.status).toBe(200);
  });
});

describe("POST /api/auth/password/reset", () => {
  it("reset válido: la clave nueva entra, la vieja no; reusar el token → 400", async () => {
    const est = await registerStudent();
    const token = await requestToken(est.correo);

    const res = await reset(token, NEW_PASSWORD);
    expect(res.status).toBe(200);
    expect(res.headers["cache-control"]).toBe("no-store");

    expect(await loginStatus(est.carnet, NEW_PASSWORD)).toBe(200);
    expect(await loginStatus(est.carnet, OLD_PASSWORD)).toBe(401);

    const reuse = await reset(token, "otra-clave-789");
    expect(reuse.status).toBe(400);
    expect(reuse.body).toEqual({ error: INVALID_LINK });
    expect(await loginStatus(est.carnet, NEW_PASSWORD)).toBe(200);

    // Aviso de "contraseña cambiada", sin enlace con token.
    const changed = h.sender.sent.filter((m) => m.to === est.correo).at(-1)!;
    expect(changed.subject).toBe("Tu contraseña de SIHA fue cambiada");
    expect(changed.text).not.toContain("#token=");
  });

  it("token expirado (reloj +31 min) → 400 y la clave no cambia", async () => {
    const est = await registerStudent();
    const token = await requestToken(est.correo);
    h.advanceMinutes(31);

    const res = await reset(token, NEW_PASSWORD);
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: INVALID_LINK });
    expect(await loginStatus(est.carnet, OLD_PASSWORD)).toBe(200);
  });

  it("token inventado, vacío, no string o enorme → 400 con el mismo mensaje", async () => {
    for (const token of ["inventado-xyz", "", 42, null, "a".repeat(201)]) {
      const res = await reset(token, NEW_PASSWORD);
      expect(res.status).toBe(400);
      expect(res.body).toEqual({ error: INVALID_LINK });
    }
  });

  it("contraseña inválida → 400 con el mensaje de la política y el token sigue sirviendo", async () => {
    const est = await registerStudent();
    const token = await requestToken(est.correo);

    const short = await reset(token, "corta");
    expect(short.status).toBe(400);
    expect(short.body.error).toMatch(/al menos 8 caracteres/);
    const long = await reset(token, "ñ".repeat(37));
    expect(long.status).toBe(400);
    expect(long.body.error).toMatch(/72 bytes/);

    expect((await reset(token, NEW_PASSWORD)).status).toBe(200);
  });
});

describe("sesiones revocables", () => {
  it("JWT emitido antes del reset → 401 en /auth/me; uno posterior → 200", async () => {
    const est = await registerStudent();
    const before = await request(h.app).get("/api/auth/me").set("Authorization", `Bearer ${est.token}`);
    expect(before.status).toBe(200);

    const token = await requestToken(est.correo);
    expect((await reset(token, NEW_PASSWORD)).status).toBe(200);

    const stale = await request(h.app).get("/api/auth/me").set("Authorization", `Bearer ${est.token}`);
    expect(stale.status).toBe(401);
    expect(stale.body).toEqual({ error: "Sesión expirada, iniciá sesión de nuevo" });

    const login = await request(h.app).post("/api/auth/login").send({ carnet: est.carnet, password: NEW_PASSWORD });
    const fresh = await request(h.app).get("/api/auth/me").set("Authorization", `Bearer ${login.body.token}`);
    expect(fresh.status).toBe(200);
    expect(fresh.body.estudiante.carnet).toBe(est.carnet);
  });

  it("JWT legado sin sv sigue funcionando con version_sesion = 0", async () => {
    const est = await registerStudent();
    const legacy = jwt.sign({ carnet: est.carnet, carreraSigla: "isi" }, process.env.JWT_SECRET!, {
      expiresIn: "1h",
    });
    const res = await request(h.app).get("/api/auth/me").set("Authorization", `Bearer ${legacy}`);
    expect(res.status).toBe(200);
  });

  it("JWT de un estudiante que ya no existe → 401", async () => {
    const ghost = jwt.sign({ carnet: `${PREFIX}-nadie`, carreraSigla: "isi", sv: 0 }, process.env.JWT_SECRET!, {
      expiresIn: "1h",
    });
    const res = await request(h.app).get("/api/auth/me").set("Authorization", `Bearer ${ghost}`);
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: "Sesión expirada, iniciá sesión de nuevo" });
  });
});

describe("feature deshabilitada", () => {
  it("sender null → 503 en ambas rutas y el resto de la API responde", async () => {
    const off = makeHarness({ emailSender: null });
    const f = await forgot("alguien@test.una.ac.cr", off.app);
    const r = await reset("x", NEW_PASSWORD, off.app);
    expect(f.status).toBe(503);
    expect(r.status).toBe(503);
    expect(f.body).toEqual({ error: UNAVAILABLE });
    expect(f.headers["cache-control"]).toBe("no-store");

    const periodos = await request(off.app).get("/api/periodos");
    expect(periodos.status).toBe(200);
  });

  it("APP_BASE_URL ausente → 503 y una línea de log con el nombre de la variable", async () => {
    const off = makeHarness({ env: {} });
    expect((await forgot("alguien@test.una.ac.cr", off.app)).status).toBe(503);
    expect((await reset("x", NEW_PASSWORD, off.app)).status).toBe(503);
    expect((await request(off.app).get("/api/periodos")).status).toBe(200);

    const lines = off.logs.filter((l) => l.includes("[restablecimiento] Deshabilitado"));
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain("APP_BASE_URL");
  });
});

describe("higiene de logs", () => {
  it("ningún log contiene un token ni un enlace de restablecimiento", () => {
    expect(tokensSeen.length).toBeGreaterThan(0);
    const all = h.logs.join("\n");
    for (const token of tokensSeen) expect(all).not.toContain(token);
    expect(all).not.toContain("#token=");
  });
});
