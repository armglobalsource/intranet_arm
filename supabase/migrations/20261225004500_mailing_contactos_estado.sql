BEGIN;
-- Estado real de cada correo de la lista del mailing, una fila por correo. Se calcula al consultarla:
-- cambia sola con cada aviso de Resend y no borra ni duplica datos.
--   vigente        el servidor de la persona recibió un correo
--   sin_confirmar  se le envió y aún no hay respuesta final
--   no_vigente     rebotó, está bloqueado, marcó spam o la dirección es inválida
--   baja           pidió no recibir más
--   sin_envio      nunca se le ha enviado un mailing
CREATE VIEW arm_app.mailing_contactos_estado WITH (security_invoker = true) AS
WITH c AS (
 SELECT m.email, max(m.nombre) FILTER (WHERE m.nombre ~ '[[:alpha:]]') AS nombre, max(m.pais) AS pais,
        array_agg(DISTINCT m.fuente ORDER BY m.fuente) AS fuentes, array_agg(DISTINCT o.v ORDER BY o.v) FILTER (WHERE o.v IS NOT NULL) AS origenes
   FROM arm_app.mailing_contactos m LEFT JOIN LATERAL unnest(m.origen) AS o(v) ON true GROUP BY m.email
), e AS (
 SELECT d.email, max(d.enviado_at) AS ultimo_envio_at,
        bool_or(g.estado IN ('rebotado','bloqueado','spam')) AS rebota, bool_or(g.estado = 'entregado') AS entregado,
        bool_or(d.estado = 'fallido') AS invalida, bool_or(d.estado IN ('enviado','enviando')) AS enviado,
        (array_agg(g.motivo ORDER BY g.actualizado_at DESC) FILTER (WHERE g.estado IN ('rebotado','bloqueado','spam')))[1] AS motivo
   FROM arm_app.mailing_destinatarios d LEFT JOIN arm_app.mailing_entregas g ON g.resend_id = d.resend_id GROUP BY d.email
)
SELECT c.email, c.nombre, c.pais, c.fuentes, c.origenes,
       CASE WHEN b.email IS NOT NULL THEN 'baja' WHEN e.rebota THEN 'no_vigente' WHEN e.entregado THEN 'vigente'
            WHEN e.enviado THEN 'sin_confirmar' WHEN e.invalida THEN 'no_vigente' ELSE 'sin_envio' END AS estado,
       CASE WHEN b.email IS NOT NULL THEN 'Pidió no recibir más'
            WHEN e.rebota THEN CASE WHEN e.motivo LIKE '%hard bounce%' THEN 'La dirección no existe o no recibe'
                                    WHEN e.motivo LIKE '%general bounce%' THEN 'Falla del servidor o dominio mal escrito' ELSE e.motivo END
            WHEN e.invalida AND NOT coalesce(e.entregado, false) AND NOT coalesce(e.enviado, false) THEN 'Dirección mal escrita' END AS motivo,
       (b.email IS NULL AND coalesce(e.rebota, false) AND coalesce(e.motivo = 'Casilla llena', false)) AS quiza_temporal,
       e.ultimo_envio_at
  FROM c LEFT JOIN e ON e.email = c.email LEFT JOIN arm_app.mailing_bajas b ON b.email = c.email;
COMMENT ON VIEW arm_app.mailing_contactos_estado IS 'Estado real de cada correo del mailing (vigente, sin_confirmar, no_vigente, baja, sin_envio). Se calcula solo.';
REVOKE ALL ON arm_app.mailing_contactos_estado FROM PUBLIC, anon, authenticated, arm_api;
GRANT SELECT ON arm_app.mailing_contactos_estado TO arm_api;
COMMIT;
