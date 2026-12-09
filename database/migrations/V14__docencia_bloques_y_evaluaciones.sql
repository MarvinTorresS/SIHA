-- V14: planificación docente — bloques propios y evaluaciones.
--
-- Amplía "Mis secciones" (vista del profesor) con dos cosas que Banner
-- no tiene y que el profesor registra en SIHA:
--
--   1. bloque_personal: horas de consulta, reuniones, investigación...
--      Es SEMANAL: un mismo bloque se repite todas las semanas del ciclo
--      (por eso guarda día + horas, no una fecha). Pertenece al profesor
--      en un período; si es visible, lo ven los estudiantes de TODAS sus
--      secciones de ese período (decisión: no se asocia a una sección
--      específica para no sumar un selector más al formulario; si hiciera
--      falta, se agrega luego una columna id_seccion NULL = "todas").
--
--   2. evaluacion: quiz, parcial, entrega... de UNA sección, en una
--      semana del ciclo (1..N) y un día. El dueño se deduce de la sección
--      (seccion.id_profesor), así que no se duplica id_profesor aquí: si
--      Banner reasigna la sección, sus evaluaciones van con ella.
--
-- Las secciones nunca se borran (el ETL las marca 'agotada'), así que el
-- ON DELETE CASCADE de evaluacion solo actúa si alguien borra a mano.
-- Compatible con PostgreSQL 9.6.

BEGIN;

CREATE TABLE bloque_personal (
  id_bloque      SERIAL       PRIMARY KEY,
  id_profesor    INTEGER      NOT NULL,
  id_periodo     INTEGER      NOT NULL,
  tipo           VARCHAR(20)  NOT NULL,
  dia            VARCHAR(10)  NOT NULL,
  hora_inicio    TIME         NOT NULL,
  hora_fin       TIME         NOT NULL,
  modalidad      VARCHAR(10)  NOT NULL DEFAULT 'presencial',
  lugar          VARCHAR(120) NOT NULL DEFAULT '',
  enlace         VARCHAR(500) NOT NULL DEFAULT '',
  nota           VARCHAR(200) NOT NULL DEFAULT '',
  visible        BOOLEAN      NOT NULL DEFAULT TRUE,
  creado_en      TIMESTAMPTZ  NOT NULL DEFAULT now(),
  actualizado_en TIMESTAMPTZ  NOT NULL DEFAULT now(),
  CONSTRAINT fk_bloque_personal_profesor
    FOREIGN KEY (id_profesor) REFERENCES profesor (id_profesor) ON DELETE CASCADE,
  CONSTRAINT fk_bloque_personal_periodo
    FOREIGN KEY (id_periodo) REFERENCES periodo (id_periodo) ON DELETE CASCADE,
  CONSTRAINT ck_bloque_personal_tipo
    CHECK (tipo IN ('consulta', 'reunion', 'investigacion', 'extension', 'otro')),
  CONSTRAINT ck_bloque_personal_dia
    CHECK (dia IN ('Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado')),
  CONSTRAINT ck_bloque_personal_modalidad
    CHECK (modalidad IN ('presencial', 'virtual')),
  CONSTRAINT ck_bloque_personal_horas
    CHECK (hora_fin > hora_inicio)
);

CREATE INDEX ix_bloque_personal_profesor_periodo ON bloque_personal (id_profesor, id_periodo);

COMMENT ON TABLE bloque_personal IS
  'Bloques semanales propios del profesor (consulta, reunión...) en un período. Se repiten todas las semanas.';

CREATE TABLE evaluacion (
  id_evaluacion  SERIAL       PRIMARY KEY,
  id_seccion     INTEGER      NOT NULL,
  tipo           VARCHAR(20)  NOT NULL,
  semana         SMALLINT     NOT NULL,
  dia            VARCHAR(10)  NOT NULL,
  titulo         VARCHAR(120) NOT NULL DEFAULT '',
  visible        BOOLEAN      NOT NULL DEFAULT TRUE,
  creado_en      TIMESTAMPTZ  NOT NULL DEFAULT now(),
  actualizado_en TIMESTAMPTZ  NOT NULL DEFAULT now(),
  CONSTRAINT fk_evaluacion_seccion
    FOREIGN KEY (id_seccion) REFERENCES seccion (id_seccion) ON DELETE CASCADE,
  CONSTRAINT ck_evaluacion_tipo
    CHECK (tipo IN ('quiz', 'parcial', 'final', 'entrega', 'exposicion', 'otro')),
  -- Un ciclo de la UNA dura 16-18 semanas; 30 deja margen sin aceptar basura.
  CONSTRAINT ck_evaluacion_semana
    CHECK (semana BETWEEN 1 AND 30),
  CONSTRAINT ck_evaluacion_dia
    CHECK (dia IN ('Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'))
);

CREATE INDEX ix_evaluacion_seccion_semana ON evaluacion (id_seccion, semana);

COMMENT ON TABLE evaluacion IS
  'Evaluaciones (quiz, parcial, entrega...) de una sección en una semana del ciclo. El dueño es seccion.id_profesor.';

COMMIT;
