import { describe, it, expect } from "vitest";
import { hasPermission, isRole } from "../auth/permissions";
import { classifyIdentification, normalizeIdentification } from "../auth/identification";

describe("política de permisos", () => {
  it("el estudiante planifica lo suyo pero no administra usuarios", () => {
    expect(hasPermission("estudiante", "plan:own")).toBe(true);
    expect(hasPermission("estudiante", "users:manage")).toBe(false);
    expect(hasPermission("estudiante", "schedule:teaching")).toBe(false);
  });

  it("el profesor ve lo que imparte y nada más", () => {
    expect(hasPermission("profesor", "schedule:teaching")).toBe(true);
    expect(hasPermission("profesor", "plan:own")).toBe(false);
    expect(hasPermission("profesor", "users:manage")).toBe(false);
  });

  it("el superadmin administra usuarios y también planifica lo suyo", () => {
    expect(hasPermission("superadmin", "users:manage")).toBe(true);
    expect(hasPermission("superadmin", "plan:own")).toBe(true);
  });

  it("isRole solo acepta los roles conocidos", () => {
    expect(isRole("profesor")).toBe(true);
    expect(isRole("admin")).toBe(false);
    expect(isRole(undefined)).toBe(false);
  });
});

describe("formato de identificación", () => {
  it("quita espacios y guiones de una identificación numérica", () => {
    expect(normalizeIdentification(" 6-0495-0989 ")).toBe("604950989");
  });

  it("no toca una identificación con letras (cuentas heredadas)", () => {
    expect(normalizeIdentification("PRUEBA-ADM")).toBe("PRUEBA-ADM");
  });

  it("clasifica cédula (9 dígitos, sin 0 al inicio) y DIMEX (11-12)", () => {
    expect(classifyIdentification("604950989")).toBe("cedula");
    expect(classifyIdentification("155812345678")).toBe("dimex");
    expect(classifyIdentification("60495098")).toBeNull(); // 8 dígitos
    expect(classifyIdentification("004950989")).toBeNull(); // provincia 0
  });
});
