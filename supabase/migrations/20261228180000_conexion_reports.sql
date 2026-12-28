BEGIN;
-- Reporte semanal del equipo de Conexión: uno por campus y semana (lunes a domingo).
-- Guarda a las personas nuevas de cada encuentro, cómo llegaron, Paso 1 y Paso 2.
-- «nombre» y «detalle» son datos personales: la API solo los entrega al equipo y al administrador del campus.
CREATE TABLE IF NOT EXISTS arm_app.conexion_reports (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 campus_id bigint NOT NULL REFERENCES arm_app.campuses(id),
 week_start date NOT NULL CHECK (extract(isodow FROM week_start) = 1),
 status text NOT NULL DEFAULT 'borrador' CHECK (status IN ('borrador','enviado','observado','subido')),
 leaders text NOT NULL DEFAULT '' CHECK (char_length(leaders) <= 200),
 encounters jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(encounters) = 'array'),
 step_one integer CHECK (step_one >= 0),
 step_two integer CHECK (step_two >= 0),
 observation text CHECK (char_length(observation) <= 500),
 version integer NOT NULL DEFAULT 1,
 created_by bigint REFERENCES arm_app.users(id),
 updated_by bigint REFERENCES arm_app.users(id),
 submitted_by bigint REFERENCES arm_app.users(id),
 reviewed_by bigint REFERENCES arm_app.users(id),
 reviewed_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (campus_id, week_start)
);
CREATE INDEX IF NOT EXISTS conexion_reports_week_idx ON arm_app.conexion_reports (week_start DESC);

ALTER TABLE arm_app.conexion_reports ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON arm_app.conexion_reports FROM PUBLIC, anon, authenticated, arm_api;
GRANT SELECT, INSERT, UPDATE ON arm_app.conexion_reports TO arm_api;
DROP POLICY IF EXISTS backend_read ON arm_app.conexion_reports;
DROP POLICY IF EXISTS backend_insert ON arm_app.conexion_reports;
DROP POLICY IF EXISTS backend_update ON arm_app.conexion_reports;
CREATE POLICY backend_read ON arm_app.conexion_reports FOR SELECT TO arm_api USING (true);
CREATE POLICY backend_insert ON arm_app.conexion_reports FOR INSERT TO arm_api WITH CHECK (true);
CREATE POLICY backend_update ON arm_app.conexion_reports FOR UPDATE TO arm_api USING (true) WITH CHECK (true);
COMMIT;
