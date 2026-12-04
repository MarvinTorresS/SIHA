-- ============================================================================
-- Revierte el renombre de Administración: ETE439 → ETA432
-- ============================================================================
-- El 3/dic/2026 se cambió ETA432 por ETE439 viendo solo la oferta de 202710.
-- La corrida del ETL de esa noche mostró ETA432 "Práctica profesional
-- supervisada" en 202720 (NRC 50503, BA-ADMINI), en el Ciclo II que le
-- corresponde en la malla. ETE439, ETE407 y ETE427 (todas sección 99,
-- BA-ADMINI + LI-ADMINI) son de un plan anterior: ETA432 vuelve a la malla
-- y ETE407/ETE427 salen del catálogo de optativas.
--
-- Mismo mecanismo que 2026-12-03_codigos_banner_ingles_admin.sql.
-- Idempotente. PostgreSQL 9.6 (phpPgAdmin).
-- ============================================================================

BEGIN;

CREATE TEMP TABLE renombre (sigla VARCHAR(10), viejo VARCHAR(20), nuevo VARCHAR(20)) ON COMMIT DROP;
INSERT INTO renombre VALUES
    ('adm', 'ETE439', 'ETA432');

-- 1. Cursos nuevos
INSERT INTO curso (codigo, nombre, creditos, es_optativo)
SELECT r.nuevo, c.nombre, c.creditos, c.es_optativo
FROM renombre r JOIN curso c ON c.codigo = r.viejo
ON CONFLICT (codigo) DO NOTHING;

-- 2a. Historial: id_curso
UPDATE historial_curso h
SET id_curso = nuevo.id_curso
FROM renombre r, curso viejo, curso nuevo, estudiante e, carrera ca
WHERE viejo.codigo = r.viejo AND nuevo.codigo = r.nuevo
  AND h.id_curso = viejo.id_curso
  AND e.id_estudiante = h.id_estudiante
  AND ca.id_carrera = e.id_carrera AND ca.sigla = r.sigla
  AND NOT EXISTS (
      SELECT 1 FROM historial_curso h2
      WHERE h2.id_estudiante = h.id_estudiante AND h2.id_curso = nuevo.id_curso
  );

-- 2b. Historial: id_slot_malla
UPDATE historial_curso h
SET id_slot_malla = nuevo.id_curso
FROM renombre r, curso viejo, curso nuevo, estudiante e, carrera ca
WHERE viejo.codigo = r.viejo AND nuevo.codigo = r.nuevo
  AND h.id_slot_malla = viejo.id_curso
  AND e.id_estudiante = h.id_estudiante
  AND ca.id_carrera = e.id_carrera AND ca.sigla = r.sigla
  AND NOT EXISTS (
      SELECT 1 FROM historial_curso h2
      WHERE h2.id_estudiante = h.id_estudiante AND h2.id_slot_malla = nuevo.id_curso
  );

-- 3. Mallas
INSERT INTO curso_carrera (id_curso, id_carrera, ciclo_id, ciclo_nombre)
SELECT nuevo.id_curso, cc.id_carrera, cc.ciclo_id, cc.ciclo_nombre
FROM renombre r
JOIN curso viejo ON viejo.codigo = r.viejo
JOIN curso nuevo ON nuevo.codigo = r.nuevo
JOIN carrera ca ON ca.sigla = r.sigla
JOIN curso_carrera cc ON cc.id_curso = viejo.id_curso AND cc.id_carrera = ca.id_carrera
ON CONFLICT (id_curso, id_carrera) DO NOTHING;

DELETE FROM curso_carrera cc
USING renombre r, curso viejo, carrera ca
WHERE viejo.codigo = r.viejo AND cc.id_curso = viejo.id_curso
  AND ca.sigla = r.sigla AND cc.id_carrera = ca.id_carrera;

-- 4. ETE407 y ETE427 salen del catálogo de optativas de Administración
--    (mismo plan anterior). Su historial, si lo hubiera, NO se toca: el
--    chequeo de abajo lo muestra para decidir a mano.
DELETE FROM curso_carrera cc
USING curso c, carrera ca
WHERE c.id_curso = cc.id_curso AND c.codigo IN ('ETE407', 'ETE427')
  AND ca.id_carrera = cc.id_carrera AND ca.sigla = 'adm';

SELECT 'historial adm con ETE407/ETE427' AS chequeo, count(*)
FROM historial_curso h
JOIN curso c ON c.id_curso = h.id_curso AND c.codigo IN ('ETE407', 'ETE427')
JOIN estudiante e ON e.id_estudiante = h.id_estudiante
JOIN carrera ca ON ca.id_carrera = e.id_carrera AND ca.sigla = 'adm';

-- Verificación: 'en malla' debe listar solo los códigos nuevos y
-- 'historial con código viejo' debe dar 0 por carrera. Si no: ROLLBACK.
SELECT 'en malla' AS chequeo, r.sigla, c.codigo
FROM renombre r
JOIN carrera ca ON ca.sigla = r.sigla
JOIN curso_carrera cc ON cc.id_carrera = ca.id_carrera
JOIN curso c ON c.id_curso = cc.id_curso AND c.codigo IN (r.viejo, r.nuevo)
ORDER BY r.sigla, c.codigo;

SELECT 'historial con código viejo' AS chequeo, r.sigla, count(h.id_historial)
FROM renombre r
JOIN curso viejo ON viejo.codigo = r.viejo
JOIN carrera ca ON ca.sigla = r.sigla
LEFT JOIN estudiante e ON e.id_carrera = ca.id_carrera
LEFT JOIN historial_curso h ON h.id_estudiante = e.id_estudiante
                           AND viejo.id_curso IN (h.id_curso, h.id_slot_malla)
GROUP BY r.sigla;

COMMIT;
