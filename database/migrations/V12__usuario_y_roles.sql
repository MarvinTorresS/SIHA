-- V12: identidad y acceso (usuario) separados del perfil académico
-- (estudiante), y roles.
--
-- Hasta V11, la tabla de login ERA estudiante: un profesor o un
-- superadmin no tenían dónde vivir (estudiante exige carrera). Ahora:
--   usuario     -> quién sos: identificación, nombre, correo, contraseña, rol.
--   estudiante  -> qué sos en lo académico: carnet, carrera, ciclo (FK a usuario).
--   profesor    -> catálogo de Banner; id_usuario lo vincula a una cuenta.
--
-- Patrón expand/contract: esta migración SOLO AGREGA. Las columnas que
-- quedan duplicadas en estudiante (nombre, correo, password_hash,
-- version_sesion de V11) se borran en una migración posterior, cuando
-- todo el código lea de usuario. Así cada despliegue intermedio funciona
-- y se puede revertir.
--
-- Compatible con PostgreSQL 9.6 (producción): SERIAL en vez de IDENTITY.
-- Funciona con y sin V11 aplicada (V11 vive en la rama feat/email-infra).

BEGIN;

CREATE TABLE usuario (
  id_usuario          SERIAL       PRIMARY KEY,
  identificacion      VARCHAR(20)  NOT NULL,
  tipo_identificacion VARCHAR(10)  NOT NULL DEFAULT 'otro',
  nombre              VARCHAR(200) NOT NULL,
  correo              VARCHAR(150) NOT NULL,
  password_hash       VARCHAR(100) NOT NULL,
  rol                 VARCHAR(20)  NOT NULL DEFAULT 'estudiante',
  version_sesion      INTEGER      NOT NULL DEFAULT 0,
  creado_en           TIMESTAMPTZ  NOT NULL DEFAULT now(),
  CONSTRAINT uq_usuario_identificacion UNIQUE (identificacion),
  CONSTRAINT uq_usuario_correo UNIQUE (correo),
  CONSTRAINT ck_usuario_rol
    CHECK (rol IN ('estudiante', 'profesor', 'superadmin')),
  CONSTRAINT ck_usuario_tipo_identificacion
    CHECK (tipo_identificacion IN ('cedula', 'dimex', 'otro'))
);

-- Cada estudiante actual pasa a ser un usuario con rol estudiante, con la
-- MISMA contraseña (se copia el hash): nadie pierde su cuenta.
-- El tipo se deduce del formato; lo que no calza (cuentas PRUEBA-*, un
-- carnet mal digitado) queda 'otro' para corregirse a mano, nunca se adivina.
INSERT INTO usuario (identificacion, tipo_identificacion, nombre, correo, password_hash, creado_en)
SELECT carnet,
       CASE
         WHEN carnet ~ '^[1-9][0-9]{8}$' THEN 'cedula'
         WHEN carnet ~ '^[0-9]{11,12}$'  THEN 'dimex'
         ELSE 'otro'
       END,
       nombre, correo, password_hash, creado_en
FROM estudiante
-- Sin ORDER BY, el orden de un INSERT ... SELECT no está garantizado: así
-- los id_usuario nuevos siguen el orden de los id_estudiante originales.
ORDER BY id_estudiante;

-- Si la base tiene V11, se conserva la versión de sesión de cada cuenta.
-- EXECUTE (SQL dinámico): sin V11 la columna no existe, y una sentencia
-- estática que la nombrara fallaría.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'estudiante' AND column_name = 'version_sesion'
  ) THEN
    EXECUTE 'UPDATE usuario u SET version_sesion = e.version_sesion
             FROM estudiante e WHERE e.carnet = u.identificacion';
  END IF;
END $$;

-- estudiante -> usuario (1 a 1). Se llena antes de exigir NOT NULL.
ALTER TABLE estudiante ADD COLUMN id_usuario INTEGER;
UPDATE estudiante e SET id_usuario = u.id_usuario
FROM usuario u WHERE u.identificacion = e.carnet;
ALTER TABLE estudiante ALTER COLUMN id_usuario SET NOT NULL;
ALTER TABLE estudiante ADD CONSTRAINT uq_estudiante_usuario UNIQUE (id_usuario);
-- CASCADE: borrar la cuenta borra su perfil (y su historial, ya en cascada).
ALTER TABLE estudiante ADD CONSTRAINT fk_estudiante_usuario
  FOREIGN KEY (id_usuario) REFERENCES usuario (id_usuario) ON DELETE CASCADE;

-- La contraseña vive ahora en usuario: estudiante deja de escribirla.
ALTER TABLE estudiante ALTER COLUMN password_hash DROP NOT NULL;

-- profesor -> usuario (opcional): lo vincula el superadmin. SET NULL:
-- borrar la cuenta no borra al profesor del catálogo de Banner.
ALTER TABLE profesor ADD COLUMN id_usuario INTEGER;
ALTER TABLE profesor ADD CONSTRAINT uq_profesor_usuario UNIQUE (id_usuario);
ALTER TABLE profesor ADD CONSTRAINT fk_profesor_usuario
  FOREIGN KEY (id_usuario) REFERENCES usuario (id_usuario) ON DELETE SET NULL;

COMMENT ON TABLE usuario IS
  'Identidad y acceso de cualquier persona (estudiante, profesor, superadmin). El perfil académico vive en estudiante; el vínculo con Banner, en profesor.';
COMMENT ON COLUMN usuario.rol IS
  'Un solo rol por usuario. Todos se registran como estudiante; solo un superadmin lo cambia. Los permisos de cada rol se definen en código (api/src/auth/permissions.ts).';
COMMENT ON COLUMN usuario.version_sesion IS
  'Se incrementa al cambiar la contraseña o el rol: invalida todos los JWT emitidos antes (claim "sv").';
COMMENT ON COLUMN estudiante.password_hash IS
  'OBSOLETA desde V12 (la contraseña vive en usuario). Se borra en la migración de contracción.';

COMMIT;
