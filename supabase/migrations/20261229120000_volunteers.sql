BEGIN;
-- Voluntarios: equipos por campus con sus líderes, disponibilidad y convocatoria semanal.
-- Administradores y pastores de campus siguen en arm_app.campuses ("adminIds" y "pastorIds").
-- Las personas son las cuentas del registro (arm_app.users): aquí no se copian sus datos.
CREATE TABLE IF NOT EXISTS arm_app.volunteer_teams (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 campus_id bigint NOT NULL REFERENCES arm_app.campuses(id),
 name text NOT NULL CHECK (char_length(name) BETWEEN 2 AND 80),
 -- Clave del catálogo de voluntarios (arm_catalogos, tipo «voluntarios»); opcional.
 area_key text,
 is_active boolean NOT NULL DEFAULT true,
 created_by bigint REFERENCES arm_app.users(id) ON DELETE SET NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS volunteer_teams_name_idx ON arm_app.volunteer_teams (campus_id, lower(name)) WHERE is_active;

CREATE TABLE IF NOT EXISTS arm_app.volunteer_members (
 team_id uuid NOT NULL REFERENCES arm_app.volunteer_teams(id) ON DELETE CASCADE,
 user_id bigint NOT NULL REFERENCES arm_app.users(id) ON DELETE CASCADE,
 role text NOT NULL CHECK (role IN ('lider','voluntario')),
 added_by bigint REFERENCES arm_app.users(id) ON DELETE SET NULL,
 added_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (team_id, user_id)
);
CREATE INDEX IF NOT EXISTS volunteer_members_user_idx ON arm_app.volunteer_members (user_id);

-- Una respuesta por persona y encuentro, aunque esté en varios equipos.
CREATE TABLE IF NOT EXISTS arm_app.volunteer_availability (
 user_id bigint NOT NULL REFERENCES arm_app.users(id) ON DELETE CASCADE,
 campus_id bigint NOT NULL REFERENCES arm_app.campuses(id) ON DELETE CASCADE,
 service_date date NOT NULL,
 slot_key text NOT NULL,
 available boolean NOT NULL,
 updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (user_id, campus_id, service_date, slot_key)
);
CREATE INDEX IF NOT EXISTS volunteer_availability_campus_idx ON arm_app.volunteer_availability (campus_id, service_date);

-- Convocatoria: una por equipo y semana (lunes a domingo). En borrador solo la ven quienes la preparan.
CREATE TABLE IF NOT EXISTS arm_app.volunteer_calls (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 team_id uuid NOT NULL REFERENCES arm_app.volunteer_teams(id) ON DELETE CASCADE,
 week_start date NOT NULL CHECK (extract(isodow FROM week_start) = 1),
 status text NOT NULL DEFAULT 'borrador' CHECK (status IN ('borrador','publicada')),
 message text NOT NULL DEFAULT '' CHECK (char_length(message) <= 300),
 asked_at timestamptz,
 published_at timestamptz,
 version integer NOT NULL DEFAULT 1,
 updated_by bigint REFERENCES arm_app.users(id) ON DELETE SET NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (team_id, week_start)
);

CREATE TABLE IF NOT EXISTS arm_app.volunteer_assignments (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 call_id uuid NOT NULL REFERENCES arm_app.volunteer_calls(id) ON DELETE CASCADE,
 user_id bigint NOT NULL REFERENCES arm_app.users(id) ON DELETE CASCADE,
 service_date date NOT NULL,
 slot_key text NOT NULL,
 -- Copia del horario: si el campus lo cambia, la convocatoria conserva lo que se informó.
 slot_label text NOT NULL,
 slot_hours text NOT NULL,
 status text NOT NULL DEFAULT 'pendiente' CHECK (status IN ('pendiente','confirmado','rechazado')),
 reason text CHECK (char_length(reason) <= 200),
 responded_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (call_id, user_id, service_date, slot_key)
);
CREATE INDEX IF NOT EXISTS volunteer_assignments_user_idx ON arm_app.volunteer_assignments (user_id, service_date);

-- Solo el backend accede; la autorización por campus y equipo vive en la API.
DO $$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['volunteer_teams','volunteer_members','volunteer_availability','volunteer_calls','volunteer_assignments'] LOOP
  EXECUTE format('ALTER TABLE arm_app.%I ENABLE ROW LEVEL SECURITY', t);
  EXECUTE format('REVOKE ALL ON arm_app.%I FROM PUBLIC, anon, authenticated, arm_api', t);
  EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON arm_app.%I TO arm_api', t);
  EXECUTE format('DROP POLICY IF EXISTS arm_api_backend ON arm_app.%I', t);
  EXECUTE format('CREATE POLICY arm_api_backend ON arm_app.%I FOR ALL TO arm_api USING (true) WITH CHECK (true)', t);
 END LOOP;
END $$;
COMMIT;
