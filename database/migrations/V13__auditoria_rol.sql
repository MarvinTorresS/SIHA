-- V13: registro de cambios de rol.
--
-- Cambiar el rol de una cuenta es la acción más sensible de SIHA (un
-- superadmin puede dar cualquier rol, incluso superadmin). Cada cambio
-- queda registrado con quién lo hizo y cuándo, para poder responder
-- "¿por qué esta persona es superadmin?" sin depender de la memoria.
--
-- Solo se INSERTA: la API nunca edita ni borra filas de esta tabla.
-- Compatible con PostgreSQL 9.6.

BEGIN;

CREATE TABLE auditoria_rol (
  id_auditoria SERIAL      PRIMARY KEY,
  id_usuario   INTEGER     NOT NULL,
  -- NULL si la cuenta del superadmin que hizo el cambio se borró después.
  id_actor     INTEGER     NULL,
  rol_anterior VARCHAR(20) NOT NULL,
  rol_nuevo    VARCHAR(20) NOT NULL,
  creado_en    TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- CASCADE: si se borra la cuenta afectada, su historial de roles se va con ella.
  CONSTRAINT fk_auditoria_rol_usuario
    FOREIGN KEY (id_usuario) REFERENCES usuario (id_usuario) ON DELETE CASCADE,
  -- SET NULL: borrar al superadmin no debe borrar lo que hizo.
  CONSTRAINT fk_auditoria_rol_actor
    FOREIGN KEY (id_actor) REFERENCES usuario (id_usuario) ON DELETE SET NULL
);

CREATE INDEX ix_auditoria_rol_usuario ON auditoria_rol (id_usuario, creado_en);

COMMENT ON TABLE auditoria_rol IS
  'Historial de cambios de rol (quién, a quién, de qué rol a cuál, cuándo). Solo inserciones.';

COMMIT;
