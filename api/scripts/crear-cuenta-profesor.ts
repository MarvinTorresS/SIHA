/**
 * Crea (o convierte) una cuenta con rol PROFESOR para probar la vista
 * "Mis secciones" en local, y la vincula con su profesor de Banner.
 *
 * Uso (desde api/, en una sola línea; sirve en cmd y en PowerShell):
 *   npx ts-node scripts/crear-cuenta-profesor.ts --identificacion 111111111 --nombre "Nombre Apellido" --correo nombre.apellido@una.ac.cr --password ClaveDePrueba1
 *
 * Los datos de la persona van por argumentos y NO quedan escritos en el
 * repositorio: son datos personales reales y este script se commitea.
 *
 * Qué hace, en orden:
 *  1. Si la identificación ya existe, le pone rol profesor, la clave
 *     indicada e incrementa version_sesion (cierra sus sesiones abiertas).
 *     Si no existe, crea la cuenta (sin perfil de estudiante).
 *  2. Busca su profesor en el catálogo de Banner por CORREO (exacto, sin
 *     distinguir mayúsculas). Si lo encuentra y está libre, lo vincula.
 *  3. Si no coincide el correo, NO adivina por nombre: lista candidatos
 *     por apellido para que lo vincules a mano en el panel de Usuarios.
 *     Vincular a la persona equivocada mostraría el horario de otro.
 *
 * Es idempotente: correrlo dos veces deja lo mismo.
 */
import { parseArgs } from "node:util";
import bcrypt from "bcrypt";
import { prisma } from "../src/db";
import { classifyIdentification, normalizeIdentification } from "../src/auth/identification";

const SALT_ROUNDS = 10;

async function main() {
  const { values } = parseArgs({
    options: {
      identificacion: { type: "string" },
      nombre: { type: "string" },
      correo: { type: "string" },
      password: { type: "string" },
    },
  });
  const { nombre, correo, password } = values;
  if (!values.identificacion || !nombre || !correo || !password) {
    throw new Error("Faltan argumentos: --identificacion --nombre --correo --password");
  }
  const identificacion = normalizeIdentification(values.identificacion);
  const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);

  // 1. Cuenta con rol profesor (crear o convertir).
  const usuario = await prisma.usuario.upsert({
    where: { identificacion },
    create: {
      identificacion,
      tipo_identificacion: classifyIdentification(identificacion) ?? "otro",
      nombre,
      correo,
      password_hash: passwordHash,
      rol: "profesor",
    },
    update: { rol: "profesor", password_hash: passwordHash, version_sesion: { increment: 1 } },
  });
  console.log(`✔ Cuenta ${usuario.identificacion} (${usuario.nombre}) con rol profesor [id_usuario ${usuario.id_usuario}]`);

  // 2. Vínculo por correo.
  const porCorreo = await prisma.profesor.findFirst({
    where: { correo: { equals: correo, mode: "insensitive" } },
  });

  if (porCorreo && porCorreo.id_usuario !== null && porCorreo.id_usuario !== usuario.id_usuario) {
    console.log(`✖ "${porCorreo.nombre}" coincide por correo pero ya está vinculado a otra cuenta (id ${porCorreo.id_usuario}).`);
  } else if (porCorreo) {
    await prisma.$transaction([
      prisma.profesor.updateMany({
        where: { id_usuario: usuario.id_usuario, NOT: { id_profesor: porCorreo.id_profesor } },
        data: { id_usuario: null },
      }),
      prisma.profesor.update({ where: { id_profesor: porCorreo.id_profesor }, data: { id_usuario: usuario.id_usuario } }),
    ]);
    const porCiclo = await prisma.seccion.groupBy({
      by: ["id_periodo"],
      where: { id_profesor: porCorreo.id_profesor },
      _count: true,
    });
    const periodos = await prisma.periodo.findMany({ where: { id_periodo: { in: porCiclo.map((g) => g.id_periodo) } } });
    console.log(`✔ Vinculado con "${porCorreo.nombre}" de Banner (id_profesor ${porCorreo.id_profesor})`);
    for (const g of porCiclo) {
      const p = periodos.find((x) => x.id_periodo === g.id_periodo);
      console.log(`   · ${p?.nombre ?? g.id_periodo} (${p?.codigo}${p?.activo ? ", activo" : ""}): ${g._count} sección(es)`);
    }
    if (porCiclo.length === 0) console.log("   · No tiene secciones cargadas en tu base local.");
  } else {
    // 3. Sin coincidencia por correo: candidatos por apellido, sin vincular.
    const apellidos = nombre.split(/\s+/).filter((p) => p.length > 3);
    const candidatos = await prisma.profesor.findMany({
      where: { OR: apellidos.map((a) => ({ nombre: { contains: a, mode: "insensitive" as const } })) },
      take: 10,
    });
    console.log(`✖ Ningún profesor de Banner tiene el correo ${correo}.`);
    console.log(candidatos.length > 0 ? "  Candidatos por nombre (vinculalo en Usuarios):" : "  Tampoco hay candidatos por nombre.");
    for (const c of candidatos) console.log(`   · ${c.nombre} — ${c.correo ?? "sin correo"}`);
  }
}

main()
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
