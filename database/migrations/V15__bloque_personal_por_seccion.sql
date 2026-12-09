-- V15: un bloque propio puede ser de UN grupo (sección).
--
-- En V14 cada bloque (consulta, reunión...) valía para todas las secciones
-- del profesor. Pero una hora de consulta es de un grupo: la consulta de
-- Programación II no tiene por qué aparecerle a los de Fundamentos.
--
--   id_seccion con valor -> el bloque es de ese grupo (lo ven sus estudiantes).
--   id_seccion NULL      -> "todos mis grupos" (ej. reunión de área), como en V14.
--
-- Solo AGREGA una columna opcional: los bloques que ya existen quedan en
-- NULL y se siguen viendo igual que antes, y el código anterior a V15 la
-- ignora. Por eso se aplica en producción ANTES del merge.
--
-- Que la sección sea del mismo profesor y del mismo período lo valida la
-- API (docencia-planificacion.service.ts): es una regla entre tablas que un
-- CHECK no puede expresar.
-- Compatible con PostgreSQL 9.6.

BEGIN;

ALTER TABLE bloque_personal ADD COLUMN id_seccion INTEGER NULL;

-- CASCADE: las secciones nunca se borran (el ETL las marca 'agotada'), pero
-- si alguien borra una a mano, sus bloques se van con ella.
ALTER TABLE bloque_personal ADD CONSTRAINT fk_bloque_personal_seccion
  FOREIGN KEY (id_seccion) REFERENCES seccion (id_seccion) ON DELETE CASCADE;

CREATE INDEX ix_bloque_personal_seccion ON bloque_personal (id_seccion);

COMMENT ON COLUMN bloque_personal.id_seccion IS
  'Grupo al que pertenece el bloque. NULL = todos los grupos del profesor en ese período.';

COMMIT;
