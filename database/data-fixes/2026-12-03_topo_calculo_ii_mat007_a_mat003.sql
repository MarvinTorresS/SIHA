-- ============================================================================
-- Corrección de datos: Cálculo II de Topografía MAT007 → MAT003
-- ============================================================================
-- Contexto (3/dic/2026): Banner oferta Cálculo II para Topografía como
-- MAT003 (NRC 41767, 202710, restringido a BA-TOPOGR/LI-TOPOGR). El Excel
-- decía MAT007, así que el ETL nunca lo buscaba y SIHA no lo mostraba. El
-- Excel ya se corrigió; este script alinea lo que ya está en la BD.
--
-- Qué hace, solo para Topografía:
--   1. Crea el curso MAT003 (copiando nombre/créditos de MAT007) si no existe.
--   2. Mueve el historial de estudiantes de Topografía de MAT007 a MAT003
--      (id_curso e id_slot_malla), salvo que ya tengan una fila MAT003.
--   3. En curso_carrera: agrega MAT003 en el ciclo de MAT007 y quita MAT007.
-- No borra el curso MAT007 (otras filas podrían referenciarlo).
--
-- Idempotente: correrlo dos veces no cambia nada la segunda vez.
-- Compatible con PostgreSQL 9.6 (phpPgAdmin). Correr ANTES del primer ETL
-- con el Excel nuevo, así el ETL no avisa de historial huérfano.
-- ============================================================================

BEGIN;

-- 1. Curso MAT003
INSERT INTO curso (codigo, nombre, creditos, es_optativo)
SELECT 'MAT003', c.nombre, c.creditos, c.es_optativo
FROM curso c
WHERE c.codigo = 'MAT007'
ON CONFLICT (codigo) DO NOTHING;

-- 2a. Historial: id_curso
UPDATE historial_curso h
SET id_curso = nuevo.id_curso
FROM curso viejo, curso nuevo, estudiante e, carrera ca
WHERE viejo.codigo = 'MAT007'
  AND nuevo.codigo = 'MAT003'
  AND h.id_curso = viejo.id_curso
  AND e.id_estudiante = h.id_estudiante
  AND ca.id_carrera = e.id_carrera
  AND ca.sigla = 'topo'
  AND NOT EXISTS (
      SELECT 1 FROM historial_curso h2
      WHERE h2.id_estudiante = h.id_estudiante AND h2.id_curso = nuevo.id_curso
  );

-- 2b. Historial: id_slot_malla (slot de la malla que llenaba ese curso)
UPDATE historial_curso h
SET id_slot_malla = nuevo.id_curso
FROM curso viejo, curso nuevo, estudiante e, carrera ca
WHERE viejo.codigo = 'MAT007'
  AND nuevo.codigo = 'MAT003'
  AND h.id_slot_malla = viejo.id_curso
  AND e.id_estudiante = h.id_estudiante
  AND ca.id_carrera = e.id_carrera
  AND ca.sigla = 'topo'
  AND NOT EXISTS (
      SELECT 1 FROM historial_curso h2
      WHERE h2.id_estudiante = h.id_estudiante AND h2.id_slot_malla = nuevo.id_curso
  );

-- 3. Malla de Topografía
INSERT INTO curso_carrera (id_curso, id_carrera, ciclo_id, ciclo_nombre)
SELECT nuevo.id_curso, cc.id_carrera, cc.ciclo_id, cc.ciclo_nombre
FROM curso_carrera cc
JOIN curso viejo ON viejo.id_curso = cc.id_curso AND viejo.codigo = 'MAT007'
JOIN carrera ca ON ca.id_carrera = cc.id_carrera AND ca.sigla = 'topo'
CROSS JOIN curso nuevo
WHERE nuevo.codigo = 'MAT003'
ON CONFLICT (id_curso, id_carrera) DO NOTHING;

DELETE FROM curso_carrera cc
USING curso viejo, carrera ca
WHERE viejo.id_curso = cc.id_curso AND viejo.codigo = 'MAT007'
  AND ca.id_carrera = cc.id_carrera AND ca.sigla = 'topo';

-- Verificación: debe salir MAT003 en la malla de topo y 0 filas de
-- historial de Topografía con MAT007. Si algo no cuadra: ROLLBACK.
SELECT 'malla topo' AS chequeo, c.codigo, cc.ciclo_id
FROM curso_carrera cc
JOIN curso c ON c.id_curso = cc.id_curso
JOIN carrera ca ON ca.id_carrera = cc.id_carrera
WHERE ca.sigla = 'topo' AND c.codigo IN ('MAT003', 'MAT007');

SELECT 'historial topo con MAT007' AS chequeo, count(*)
FROM historial_curso h
JOIN curso c ON c.id_curso IN (h.id_curso, h.id_slot_malla)
JOIN estudiante e ON e.id_estudiante = h.id_estudiante
JOIN carrera ca ON ca.id_carrera = e.id_carrera
WHERE ca.sigla = 'topo' AND c.codigo = 'MAT007';

COMMIT;
