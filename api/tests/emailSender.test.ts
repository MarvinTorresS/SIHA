import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { FileEmailSender, buildUniqueFileStem } from "../src/notifications/emailSender";

const message = { to: "alguien@example.com", subject: "Asunto", html: "<p>hola</p>", text: "hola" };

describe("FileEmailSender", () => {
  let dir: string;

  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), "siha-email-"));
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("dos envíos seguidos generan dos pares de archivos distintos", async () => {
    const sender = new FileEmailSender(dir, "prueba");
    await sender.send(message);
    const firstHtml = sender.htmlPath;
    await sender.send(message);

    expect(sender.htmlPath).not.toBe(firstHtml);
    const files = (await readdir(dir)).sort();
    expect(files).toHaveLength(4);
    expect(files.filter((f) => f.endsWith(".html"))).toHaveLength(2);
    expect(files.every((f) => f.startsWith("prueba-"))).toBe(true);
  });

  it("escribe el asunto como primera línea del .txt y no incluye el destinatario", async () => {
    const sender = new FileEmailSender(dir, "prueba");
    await sender.send(message);
    const txt = await readFile(sender.textPath, "utf8");
    const html = await readFile(sender.htmlPath, "utf8");

    expect(txt.split("\n")[0]).toBe("Asunto");
    expect(txt).not.toContain(message.to);
    expect(html).not.toContain(message.to);
  });

  it("htmlPath antes de enviar lanza un error claro", () => {
    const sender = new FileEmailSender(dir, "prueba");
    expect(() => sender.htmlPath).toThrow(/todavía no se envió/);
  });
});

describe("buildUniqueFileStem", () => {
  it("tiene la forma base-timestamp-sufijo sin caracteres inválidos en Windows", () => {
    const stem = buildUniqueFileStem("base", new Date("2026-11-23T10:20:30.456Z"));
    expect(stem).toMatch(/^base-2026-11-23T10-20-30-456Z-[0-9a-f]{6}$/);
    expect(stem).not.toMatch(/[:<>"/\\|?*]/);
  });
});
