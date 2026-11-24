-- V11: "Olvidé mi contraseña" + sesiones revocables.
--
-- Aditiva: el código anterior ignora la columna y la tabla nuevas, así que
-- puede aplicarse ANTES del deploy del código que las usa.
--
-- Compatible con PostgreSQL 9.6 (producción, se aplica a mano en phpPgAdmin):
-- SERIAL en vez de IDENTITY, sin gen_random_uuid (los tokens los genera la
-- API con crypto.randomBytes).

BEGIN;

-- Se incrementa al cambiar la contraseña. El JWT lleva esta versión ("sv")
-- y requireAuth rechaza los que no coinciden: así un reset cierra todas las
-- sesiones abiertas. Default 0 = los JWT emitidos antes de esta migración
-- (sin "sv", que cuentan como 0) siguen siendo válidos.
ALTER TABLE estudiante ADD COLUMN version_sesion INTEGER NOT NULL DEFAULT 0;

CREATE TABLE password_reset_token (
  id_token      SERIAL      PRIMARY KEY,
  id_estudiante INTEGER     NOT NULL,
  token_hash    CHAR(64)    NOT NULL,
  expira_en     TIMESTAMPTZ NOT NULL,
  usado_en      TIMESTAMPTZ NULL,
  creado_en     TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT fk_password_reset_token_estudiante
    FOREIGN KEY (id_estudiante) REFERENCES estudiante (id_estudiante) ON DELETE CASCADE,
  CONSTRAINT uq_password_reset_token_hash UNIQUE (token_hash)
);

-- Cuenta las solicitudes por hora de cada estudiante y purga las viejas.
CREATE INDEX ix_password_reset_token_estudiante_creado
  ON password_reset_token (id_estudiante, creado_en);

COMMENT ON TABLE password_reset_token IS
  'Enlaces de restablecimiento de contraseña. Las filas NO se borran al usarse ni al invalidarse (usado_en se completa): se cuentan para el límite de 3 solicitudes por hora por estudiante. La API purga las de más de 24 h.';
COMMENT ON COLUMN password_reset_token.token_hash IS
  'SHA-256 en hex del token enviado por correo. Se guarda el hash y nunca el token: quien lea esta tabla (respaldo, consulta, filtración) no puede usar los enlaces vigentes. Al canjear, la API hashea el token recibido y lo compara.';
COMMENT ON COLUMN password_reset_token.usado_en IS
  'Momento en que el token se canjeó O se invalidó (por una solicitud nueva o por un cambio de contraseña). NULL = todavía utilizable si no expiró.';
COMMENT ON COLUMN estudiante.version_sesion IS
  'Versión de sesión: se incrementa al cambiar la contraseña e invalida todos los JWT emitidos antes (claim "sv").';

COMMIT;
