BEGIN;
-- Qué pasó con cada correo del mailing según los avisos (webhook) de Resend.
-- Va aparte de mailing_destinatarios porque el aviso puede llegar antes de guardar el id del correo.
CREATE TABLE arm_app.mailing_entregas (
 resend_id text PRIMARY KEY CHECK (char_length(resend_id) BETWEEN 1 AND 100),
 estado text NOT NULL CHECK (estado IN ('demorado','entregado','bloqueado','rebotado','spam')),
 motivo text CHECK (char_length(motivo) <= 300),
 actualizado_at timestamptz NOT NULL DEFAULT now()
);
-- Una sola fila: cuándo llegó el último aviso, para saber si la conexión funciona.
CREATE TABLE arm_app.mailing_conexion (
 id boolean PRIMARY KEY DEFAULT true CHECK (id),
 ultimo_aviso_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX mailing_destinatarios_resend_idx ON arm_app.mailing_destinatarios (resend_id) WHERE resend_id IS NOT NULL;
CREATE INDEX mailing_destinatarios_en_curso_idx ON arm_app.mailing_destinatarios (email) WHERE estado = 'enviando';

DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['mailing_entregas','mailing_conexion'] LOOP
  EXECUTE format('ALTER TABLE arm_app.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('REVOKE ALL ON arm_app.%I FROM PUBLIC,anon,authenticated,arm_api',t);
  EXECUTE format('GRANT SELECT,INSERT,UPDATE ON arm_app.%I TO arm_api',t);
  EXECUTE format('CREATE POLICY backend_read ON arm_app.%I FOR SELECT TO arm_api USING (true)',t);
  EXECUTE format('CREATE POLICY backend_insert ON arm_app.%I FOR INSERT TO arm_api WITH CHECK (true)',t);
  EXECUTE format('CREATE POLICY backend_update ON arm_app.%I FOR UPDATE TO arm_api USING (true) WITH CHECK (true)',t);
 END LOOP;
END $$;
COMMIT;
