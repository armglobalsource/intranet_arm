BEGIN;
-- Clics en los enlaces de un mailing: una fila por persona y enlace, con cuántas veces y cuándo.
CREATE TABLE arm_app.mailing_clics (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 destinatario_id bigint NOT NULL REFERENCES arm_app.mailing_destinatarios(id) ON DELETE CASCADE,
 url text NOT NULL CHECK (char_length(url) <= 4000),
 veces integer NOT NULL DEFAULT 1 CHECK (veces > 0),
 primero_at timestamptz NOT NULL DEFAULT now(),
 ultimo_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX mailing_clics_persona_enlace_idx ON arm_app.mailing_clics (destinatario_id, md5(url));

ALTER TABLE arm_app.mailing_clics ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON arm_app.mailing_clics FROM PUBLIC,anon,authenticated,arm_api;
GRANT SELECT,INSERT,UPDATE ON arm_app.mailing_clics TO arm_api;
CREATE POLICY backend_read ON arm_app.mailing_clics FOR SELECT TO arm_api USING (true);
CREATE POLICY backend_insert ON arm_app.mailing_clics FOR INSERT TO arm_api WITH CHECK (true);
CREATE POLICY backend_update ON arm_app.mailing_clics FOR UPDATE TO arm_api USING (true) WITH CHECK (true);
COMMIT;
