import { describe, it, expect } from "vitest";
import { checkDatabaseUrlIsLocal } from "./support/databaseGuard";

describe("checkDatabaseUrlIsLocal", () => {
  it("localhost pasa", () => {
    expect(checkDatabaseUrlIsLocal("postgresql://u:p@localhost:5432/sistema_horarios")).toEqual({
      safe: true,
      host: "localhost",
    });
  });

  it("127.0.0.1 pasa (también con esquema postgres://)", () => {
    expect(checkDatabaseUrlIsLocal("postgres://u:p@127.0.0.1:5432/db").safe).toBe(true);
  });

  it("host remoto aborta y el motivo no incluye credenciales", () => {
    const result = checkDatabaseUrlIsLocal("postgresql://usuario:clave-secreta@db.remoto.example:5432/db");
    expect(result.safe).toBe(false);
    if (!result.safe) {
      expect(result.reason).toContain("db.remoto.example");
      expect(result.reason).not.toContain("clave-secreta");
      expect(result.reason).not.toContain("usuario");
    }
  });

  it("subdominio que empieza con localhost aborta", () => {
    expect(checkDatabaseUrlIsLocal("postgresql://u:p@localhost.attacker.example:5432/db").safe).toBe(false);
  });

  it("?host= en la query aborta aunque el host sea localhost", () => {
    expect(checkDatabaseUrlIsLocal("postgresql://u:p@localhost:5432/db?host=remoto.example").safe).toBe(false);
  });

  it("URL malformada, vacía o ausente aborta", () => {
    for (const url of ["no es una url", "localhost:5432", "", "   ", undefined]) {
      expect(checkDatabaseUrlIsLocal(url).safe).toBe(false);
    }
  });

  it("esquema que no es postgres aborta", () => {
    expect(checkDatabaseUrlIsLocal("mysql://u:p@localhost:3306/db").safe).toBe(false);
  });
});
