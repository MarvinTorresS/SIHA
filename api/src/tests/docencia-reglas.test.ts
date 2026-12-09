import { describe, it, expect } from "vitest";
import {
  SEMANAS_POR_DEFECTO,
  ValidacionError,
  calcularCalendario,
  validarBloque,
  validarEvaluacion,
} from "../services/docencia-reglas";

const BLOQUE = { tipo: "consulta", dia: "Martes", horaInicio: "10:00", horaFin: "11:00" };

describe("validarBloque", () => {
  it("completa los valores por defecto (presencial y visible)", () => {
    expect(validarBloque(BLOQUE)).toEqual({
      ...BLOQUE,
      nrc: null,
      modalidad: "presencial",
      lugar: "",
      enlace: "",
      nota: "",
      visible: true,
    });
  });

  it("sin grupo (ausente o vacío) es null = todos los grupos; con grupo, el NRC limpio", () => {
    expect(validarBloque({ ...BLOQUE, nrc: "" }).nrc).toBeNull();
    expect(validarBloque({ ...BLOQUE, nrc: null }).nrc).toBeNull();
    expect(validarBloque({ ...BLOQUE, nrc: " 40123 " }).nrc).toBe("40123");
  });

  it("rechaza fin antes o igual al inicio", () => {
    expect(() => validarBloque({ ...BLOQUE, horaFin: "10:00" })).toThrow(ValidacionError);
  });

  it("rechaza horas fuera del rango del campus o mal escritas", () => {
    expect(() => validarBloque({ ...BLOQUE, horaInicio: "05:00" })).toThrow(/06:00/);
    expect(() => validarBloque({ ...BLOQUE, horaFin: "23:00" })).toThrow(/22:00/);
    expect(() => validarBloque({ ...BLOQUE, horaInicio: "9:00" })).toThrow(/HH:MM/);
  });

  it("rechaza tipos y días que no existen (incluido domingo)", () => {
    expect(() => validarBloque({ ...BLOQUE, tipo: "fiesta" })).toThrow(ValidacionError);
    expect(() => validarBloque({ ...BLOQUE, dia: "Domingo" })).toThrow(ValidacionError);
  });

  it("guarda un solo dato de ubicación según la modalidad", () => {
    const virtual = validarBloque({ ...BLOQUE, modalidad: "virtual", lugar: "Oficina 21", enlace: "https://zoom.us/j/1" });
    expect(virtual.lugar).toBe("");
    expect(virtual.enlace).toBe("https://zoom.us/j/1");

    const presencial = validarBloque({ ...BLOQUE, lugar: " Oficina 21 ", enlace: "https://zoom.us/j/1" });
    expect(presencial.lugar).toBe("Oficina 21");
    expect(presencial.enlace).toBe("");
  });

  it("solo acepta enlaces http(s): javascript: sería un XSS para los estudiantes", () => {
    expect(() => validarBloque({ ...BLOQUE, modalidad: "virtual", enlace: "javascript:alert(1)" })).toThrow(/https/);
    expect(() => validarBloque({ ...BLOQUE, modalidad: "virtual", enlace: "zoom.us/j/1" })).toThrow(ValidacionError);
  });

  it("rechaza un cuerpo que no es objeto", () => {
    expect(() => validarBloque(null)).toThrow(ValidacionError);
    expect(() => validarBloque([BLOQUE])).toThrow(ValidacionError);
  });
});

describe("validarEvaluacion", () => {
  const EVAL = { nrc: "40123", tipo: "quiz", semana: 4, dia: "Miércoles" };

  it("acepta una evaluación válida y la deja visible por defecto", () => {
    expect(validarEvaluacion(EVAL, 16)).toEqual({ ...EVAL, titulo: "", visible: true });
  });

  it("valida la semana contra el largo real del ciclo", () => {
    expect(() => validarEvaluacion({ ...EVAL, semana: 17 }, 16)).toThrow(/entre 1 y 16/);
    expect(() => validarEvaluacion({ ...EVAL, semana: 0 }, 16)).toThrow(ValidacionError);
    expect(() => validarEvaluacion({ ...EVAL, semana: 2.5 }, 16)).toThrow(ValidacionError);
    expect(validarEvaluacion({ ...EVAL, semana: 17 }, 17).semana).toBe(17);
  });

  it("exige la sección", () => {
    expect(() => validarEvaluacion({ ...EVAL, nrc: " " }, 16)).toThrow(/sección/);
  });
});

describe("calcularCalendario", () => {
  const d = (s: string) => new Date(`${s}T00:00:00Z`);

  it("arranca el lunes de la semana de la primera clase", () => {
    // 13 de enero de 2027 es miércoles -> lunes 11.
    expect(calcularCalendario([d("2027-01-13")], []).inicio).toBe("2027-01-11");
  });

  it("cuenta las semanas hasta la última fecha de fin", () => {
    // Lunes 11 ene + 16 semanas = sábado 1 may.
    expect(calcularCalendario([d("2027-01-11")], [d("2027-05-01")])).toEqual({ inicio: "2027-01-11", semanas: 16 });
    expect(calcularCalendario([d("2027-01-11")], [d("2027-05-08")]).semanas).toBe(17);
  });

  it("usa 16 semanas cuando no hay fechas o son absurdas", () => {
    expect(calcularCalendario([], [])).toEqual({ inicio: null, semanas: SEMANAS_POR_DEFECTO });
    expect(calcularCalendario([d("2027-01-11")], [d("2026-01-01")]).semanas).toBe(SEMANAS_POR_DEFECTO);
    expect(calcularCalendario([d("2027-01-11")], [d("2028-06-01")]).semanas).toBe(SEMANAS_POR_DEFECTO);
  });
});
