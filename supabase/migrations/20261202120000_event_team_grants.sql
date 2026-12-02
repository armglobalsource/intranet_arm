BEGIN;
-- Equipo de eventos: accesos al módulo Eventos que se dan por persona y se SUMAN a su rol.
-- Así nadie pierde los permisos de su rol (líder, productor, estadísticas…) por ayudar en eventos.
-- Solo se aceptan permisos del módulo Eventos.
CREATE TABLE IF NOT EXISTS arm_app.user_permission_grants (
 user_id bigint NOT NULL REFERENCES arm_app.users(id) ON DELETE CASCADE,
 permission text NOT NULL CHECK (permission IN ('eventos:manageAll','eventos:manageCampus','eventos:organize','eventos:checkin','eventos:refund')),
 granted_by bigint REFERENCES arm_app.users(id) ON DELETE SET NULL,
 granted_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (user_id, permission)
);

ALTER TABLE arm_app.user_permission_grants ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON arm_app.user_permission_grants FROM PUBLIC, anon, authenticated, arm_api;
GRANT SELECT, INSERT, UPDATE, DELETE ON arm_app.user_permission_grants TO arm_api;
DROP POLICY IF EXISTS backend_read ON arm_app.user_permission_grants;
DROP POLICY IF EXISTS backend_insert ON arm_app.user_permission_grants;
DROP POLICY IF EXISTS backend_update ON arm_app.user_permission_grants;
DROP POLICY IF EXISTS backend_delete ON arm_app.user_permission_grants;
CREATE POLICY backend_read ON arm_app.user_permission_grants FOR SELECT TO arm_api USING (true);
CREATE POLICY backend_insert ON arm_app.user_permission_grants FOR INSERT TO arm_api WITH CHECK (true);
CREATE POLICY backend_update ON arm_app.user_permission_grants FOR UPDATE TO arm_api USING (true) WITH CHECK (true);
CREATE POLICY backend_delete ON arm_app.user_permission_grants FOR DELETE TO arm_api USING (true);
COMMIT;
