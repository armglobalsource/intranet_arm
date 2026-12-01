BEGIN;
-- Notas de contexto de Estadísticas: explican una semana con volumen inusual (p. ej. Navidad).
-- Se muestran en rojo en los gráficos, el control y el reporte semanal. Sin campus, aplican a todos.
CREATE TABLE IF NOT EXISTS arm_app.statistics_notes (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 campus_id bigint REFERENCES arm_app.campuses(id) ON DELETE CASCADE,
 week_start date NOT NULL CHECK (extract(isodow FROM week_start) = 1),
 text text NOT NULL CHECK (char_length(text) BETWEEN 1 AND 500),
 unusual boolean NOT NULL DEFAULT true,
 created_by bigint REFERENCES arm_app.users(id),
 updated_by bigint REFERENCES arm_app.users(id),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS statistics_notes_week_uq ON arm_app.statistics_notes ((coalesce(campus_id, 0)), week_start);

ALTER TABLE arm_app.statistics_notes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON arm_app.statistics_notes FROM PUBLIC, anon, authenticated, arm_api;
GRANT SELECT, INSERT, UPDATE, DELETE ON arm_app.statistics_notes TO arm_api;
DROP POLICY IF EXISTS backend_read ON arm_app.statistics_notes;
DROP POLICY IF EXISTS backend_insert ON arm_app.statistics_notes;
DROP POLICY IF EXISTS backend_update ON arm_app.statistics_notes;
DROP POLICY IF EXISTS backend_delete ON arm_app.statistics_notes;
CREATE POLICY backend_read ON arm_app.statistics_notes FOR SELECT TO arm_api USING (true);
CREATE POLICY backend_insert ON arm_app.statistics_notes FOR INSERT TO arm_api WITH CHECK (true);
CREATE POLICY backend_update ON arm_app.statistics_notes FOR UPDATE TO arm_api USING (true) WITH CHECK (true);
CREATE POLICY backend_delete ON arm_app.statistics_notes FOR DELETE TO arm_api USING (true);

-- Equipo de Estadísticas: el rol «Estadísticas» pasa a administrar el módulo (todos los campus,
-- corregir reportes subidos, notas de contexto y registrar reportes pendientes). No aprueba reportes:
-- eso sigue siendo del administrador de cada campus.
DO $$
DECLARE kind text;
BEGIN
 SELECT data_type INTO kind FROM information_schema.columns
  WHERE table_schema = 'arm_app' AND table_name = 'roles' AND column_name = 'permissions';
 IF kind = 'jsonb' THEN
  UPDATE arm_app.roles SET permissions = '["estadisticas:view","estadisticas:viewAll","estadisticas:manage","encuentros:view","encuentros:create"]'::jsonb,
   description = 'Equipo de Estadísticas: ve todos los campus, registra reportes pendientes, corrige reportes subidos y escribe notas de contexto.', "updatedAt" = now()
   WHERE lower(name) = 'estadísticas';
 ELSE
  UPDATE arm_app.roles SET permissions = ARRAY['estadisticas:view','estadisticas:viewAll','estadisticas:manage','encuentros:view','encuentros:create']::text[],
   description = 'Equipo de Estadísticas: ve todos los campus, registra reportes pendientes, corrige reportes subidos y escribe notas de contexto.', "updatedAt" = now()
   WHERE lower(name) = 'estadísticas';
 END IF;
END $$;
COMMIT;
