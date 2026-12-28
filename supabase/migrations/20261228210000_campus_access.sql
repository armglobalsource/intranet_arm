BEGIN;
-- Funciones por campus: lo que una persona hace en los reportes de UN campus (registrar, aprobar, Conexión, ver cifras).
-- Se suman a su rol, no lo reemplazan, y solo rigen mientras la persona siga en ese campus: si cambia de campus en
-- su perfil quedan en pausa, así nadie obtiene los datos de otro campus.
CREATE TABLE IF NOT EXISTS arm_app.campus_access (
 user_id bigint NOT NULL REFERENCES arm_app.users(id) ON DELETE CASCADE,
 campus_id bigint NOT NULL REFERENCES arm_app.campuses(id) ON DELETE CASCADE,
 permission text NOT NULL CHECK (permission IN ('encuentros:create','encuentros:view','encuentros:review','conexion:report','conexion:review','estadisticas:view')),
 granted_by bigint REFERENCES arm_app.users(id) ON DELETE SET NULL,
 granted_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (user_id, permission)
);
CREATE INDEX IF NOT EXISTS campus_access_campus_idx ON arm_app.campus_access (campus_id);

ALTER TABLE arm_app.campus_access ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON arm_app.campus_access FROM PUBLIC, anon, authenticated, arm_api;
GRANT SELECT, INSERT, DELETE ON arm_app.campus_access TO arm_api;
DROP POLICY IF EXISTS backend_read ON arm_app.campus_access;
DROP POLICY IF EXISTS backend_insert ON arm_app.campus_access;
DROP POLICY IF EXISTS backend_delete ON arm_app.campus_access;
CREATE POLICY backend_read ON arm_app.campus_access FOR SELECT TO arm_api USING (true);
CREATE POLICY backend_insert ON arm_app.campus_access FOR INSERT TO arm_api WITH CHECK (true);
CREATE POLICY backend_delete ON arm_app.campus_access FOR DELETE TO arm_api USING (true);
COMMIT;
