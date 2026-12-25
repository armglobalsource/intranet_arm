BEGIN;
-- Contactos cuyo correo ya no sirve. Salen de mailing_contactos, que queda solo con correos utilizables,
-- pero se guardan aquí con el motivo para poder corregirlos o devolverlos.
CREATE TABLE arm_app.mailing_contactos_archivo (
 email text NOT NULL,
 fuente text NOT NULL,
 nombre text,
 pais text,
 origen text[] NOT NULL DEFAULT '{}',
 importado_at timestamptz,
 motivo text,
 quiza_temporal boolean NOT NULL DEFAULT false,
 archivado_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (email, fuente)
);
ALTER TABLE arm_app.mailing_contactos_archivo ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON arm_app.mailing_contactos_archivo FROM PUBLIC, anon, authenticated, arm_api;
GRANT SELECT ON arm_app.mailing_contactos_archivo TO arm_api;
CREATE POLICY backend_read ON arm_app.mailing_contactos_archivo FOR SELECT TO arm_api USING (true);

-- Se puede repetir cuando lleguen más rebotes: SELECT arm_app.mailing_archivar_no_vigentes();
CREATE FUNCTION arm_app.mailing_archivar_no_vigentes() RETURNS integer LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE n integer; BEGIN
 INSERT INTO arm_app.mailing_contactos_archivo AS a (email, fuente, nombre, pais, origen, importado_at, motivo, quiza_temporal)
 SELECT m.email, m.fuente, m.nombre, m.pais, m.origen, m.importado_at, v.motivo, v.quiza_temporal
   FROM arm_app.mailing_contactos m JOIN arm_app.mailing_contactos_estado v ON v.email = m.email WHERE v.estado = 'no_vigente'
 ON CONFLICT (email, fuente) DO UPDATE SET nombre = excluded.nombre, pais = excluded.pais, origen = excluded.origen, importado_at = excluded.importado_at,
   motivo = excluded.motivo, quiza_temporal = excluded.quiza_temporal, archivado_at = now();
 -- Solo se quita lo que ya quedó guardado en el archivo en esta misma operación.
 DELETE FROM arm_app.mailing_contactos m USING arm_app.mailing_contactos_archivo a WHERE a.email = m.email AND a.fuente = m.fuente AND a.archivado_at = now();
 GET DIAGNOSTICS n = ROW_COUNT;
 RETURN n;
END $$;
REVOKE ALL ON FUNCTION arm_app.mailing_archivar_no_vigentes() FROM PUBLIC, anon, authenticated, arm_api;
COMMIT;
