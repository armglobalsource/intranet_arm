BEGIN;
-- Mailing: correos masivos a la comunidad ARM (contactos de Wix y de Grupos Pequeños).

-- 1. Contactos importados. Solo nombre, correo, país y de dónde viene (sin RUT, teléfono ni respuestas).
--    Mismas columnas que los archivos preparados «gp_parte_*.sql» y «wix_parte_*.sql»
--    (se cargan con backend/scripts/mailing-cargar-contactos.cjs).
CREATE TABLE arm_app.mailing_contactos (
 email text NOT NULL,
 fuente text NOT NULL CHECK (fuente IN ('wix','gp')),
 nombre text,
 pais text,
 origen text[] NOT NULL DEFAULT '{}',
 importado_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (email, fuente)
);

-- 2. Cada envío: qué se mandó, a qué audiencia, quién lo envió y cómo resultó.
CREATE TABLE arm_app.mailing_campanas (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 asunto text NOT NULL CHECK (char_length(asunto) BETWEEN 1 AND 150),
 remitente text NOT NULL CHECK (char_length(remitente) BETWEEN 1 AND 80),
 html text NOT NULL,
 audiencia jsonb NOT NULL,
 total integer NOT NULL DEFAULT 0 CHECK (total >= 0),
 estado text NOT NULL DEFAULT 'enviando' CHECK (estado IN ('enviando','detenida','enviada')),
 creado_por bigint REFERENCES arm_app.users(id) ON DELETE SET NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 terminada_at timestamptz
);
CREATE INDEX mailing_campanas_fecha_idx ON arm_app.mailing_campanas (created_at DESC);
CREATE INDEX mailing_campanas_creado_por_idx ON arm_app.mailing_campanas (creado_por);

-- 3. Destinatarios de cada envío. Se reservan por lote para que dos pestañas (o un reintento) no dupliquen correos.
CREATE TABLE arm_app.mailing_destinatarios (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 campana_id uuid NOT NULL REFERENCES arm_app.mailing_campanas(id) ON DELETE CASCADE,
 email text NOT NULL,
 nombre text,
 estado text NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente','enviando','enviado','fallido','omitido')),
 lote uuid,
 reservado_at timestamptz,
 enviado_at timestamptz,
 resend_id text,
 error text,
 UNIQUE (campana_id, email)
);
CREATE INDEX mailing_destinatarios_estado_idx ON arm_app.mailing_destinatarios (campana_id, estado, id);

-- 4. Quienes pidieron no recibir más mailings. Los correos de cuenta, entradas y pagos no pasan por aquí.
CREATE TABLE arm_app.mailing_bajas (
 email text PRIMARY KEY,
 campana_id uuid REFERENCES arm_app.mailing_campanas(id) ON DELETE SET NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX mailing_bajas_campana_idx ON arm_app.mailing_bajas (campana_id);

DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['mailing_contactos','mailing_campanas','mailing_destinatarios','mailing_bajas'] LOOP
  EXECUTE format('ALTER TABLE arm_app.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('REVOKE ALL ON arm_app.%I FROM PUBLIC,anon,authenticated,arm_api',t);
  EXECUTE format('GRANT SELECT,INSERT,UPDATE ON arm_app.%I TO arm_api',t);
  EXECUTE format('CREATE POLICY backend_read ON arm_app.%I FOR SELECT TO arm_api USING (true)',t);
  EXECUTE format('CREATE POLICY backend_insert ON arm_app.%I FOR INSERT TO arm_api WITH CHECK (true)',t);
  EXECUTE format('CREATE POLICY backend_update ON arm_app.%I FOR UPDATE TO arm_api USING (true) WITH CHECK (true)',t);
 END LOOP;
END $$;
COMMIT;
