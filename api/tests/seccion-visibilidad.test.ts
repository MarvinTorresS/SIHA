import { describe, it, expect } from "vitest";
import { isSectionVisibleToCareer } from "../src/services/seccion-visibilidad";

/**
 * Prueba unitaria (sin BD): regla de visibilidad de secciones por carrera.
 * Casos reales de 202710 (Ciclo I 2027), revisados contra Banner el 3/dic/2026.
 */
describe("isSectionVisibleToCareer", () => {
  it("una sección compartida se ve en todas las carreras que admite (LIX410 sec. 91)", () => {
    const metadata = { banner_program: "adm", banner_programs: ["adm", "itecad", "topo"] };
    expect(isSectionVisibleToCareer(metadata, "adm")).toBe(true);
    expect(isSectionVisibleToCareer(metadata, "itecad")).toBe(true);
    expect(isSectionVisibleToCareer(metadata, "topo")).toBe(true);
    expect(isSectionVisibleToCareer(metadata, "isi")).toBe(false);
  });

  it("con banner_programs, banner_program ya no decide", () => {
    const metadata = { banner_program: "isi", banner_programs: ["isi", "topo"] };
    expect(isSectionVisibleToCareer(metadata, "topo")).toBe(true);
  });

  it("una lista vacía no se muestra a nadie", () => {
    expect(isSectionVisibleToCareer({ banner_program: null, banner_programs: [] }, "isi")).toBe(false);
  });

  it("filas del formato anterior conservan la regla vieja", () => {
    expect(isSectionVisibleToCareer({ banner_program: "isi" }, "isi")).toBe(true);
    expect(isSectionVisibleToCareer({ banner_program: "isi" }, "topo")).toBe(false);
    expect(isSectionVisibleToCareer({}, "topo")).toBe(true);
    expect(isSectionVisibleToCareer(null, "topo")).toBe(true);
  });
});
