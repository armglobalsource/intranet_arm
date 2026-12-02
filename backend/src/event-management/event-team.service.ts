import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { DatabaseService } from '../common/database/database.service';
import { hasPermission } from '../common/permissions';

/**
 * Equipo de eventos: da acceso al menú Eventos a una persona con un clic. El acceso se guarda por
 * persona y se SUMA a su rol (no lo reemplaza), así nadie pierde lo que ya tenía.
 *   · Quien administra todo (administrador del sistema, «Roles» o «Administrar todos los eventos»)
 *     asigna cualquier nivel a cualquier persona.
 *   · Quien administra los eventos de su campus suma organizadores y personal de puerta de su campus.
 */
export type EventTeamLevel = 'admin' | 'campus' | 'organizador' | 'puerta';

export const EVENT_TEAM_LEVELS: Record<EventTeamLevel, { label: string; permissions: string[] }> = {
  admin: { label: 'Administración general', permissions: ['eventos:manageAll', 'eventos:refund'] },
  campus: { label: 'Administra su campus', permissions: ['eventos:manageCampus'] },
  organizador: { label: 'Organizador', permissions: ['eventos:organize'] },
  puerta: { label: 'Control de acceso', permissions: ['eventos:checkin'] },
};
const ORDER: EventTeamLevel[] = ['admin', 'campus', 'organizador', 'puerta'];
const CAMPUS_LEVELS: EventTeamLevel[] = ['organizador', 'puerta'];
const EVENT_PERMISSIONS = [...new Set(ORDER.flatMap((l) => EVENT_TEAM_LEVELS[l].permissions))];

export type EventTeamActor = { sub: number; campusId?: number | null; permissions: string[] };

/** Nivel que corresponde a un conjunto de permisos de Eventos (el más alto), o null si no tiene ninguno. */
export function levelOf(permissions: string[]): EventTeamLevel | null {
  if (permissions.includes('*')) return 'admin';
  for (const level of ORDER) if (EVENT_TEAM_LEVELS[level].permissions.some((p) => hasPermission(permissions, p) && p !== 'eventos:refund')) return level;
  return null;
}

/** Qué puede hacer quien abre la pantalla: todo, solo su campus o nada. */
export function teamScope(actor: EventTeamActor): { full: boolean; campusId: number | null; levels: EventTeamLevel[] } {
  const p = actor.permissions ?? [];
  if (hasPermission(p, 'roles:manage') || hasPermission(p, 'eventos:manageAll')) return { full: true, campusId: null, levels: ORDER };
  if (hasPermission(p, 'eventos:manageCampus')) {
    if (actor.campusId == null) throw new ForbiddenException('Tu cuenta no tiene campus asignado');
    return { full: false, campusId: Number(actor.campusId), levels: CAMPUS_LEVELS };
  }
  throw new ForbiddenException('No tienes acceso al equipo de eventos');
}

export interface EventTeamMember {
  id: number; nombre: string; email: string; campus: string | null; campusId: number | null;
  /** Nivel dado en esta pantalla (se puede cambiar o quitar). */
  nivel: EventTeamLevel | null;
  /** Nivel que ya trae su rol (no se cambia desde aquí). */
  nivelPorRol: EventTeamLevel | null;
  rol: string | null;
  esAdministrador: boolean;
}

const NAME = `coalesce(nullif(trim(concat_ws(' ', u."firstName", u."lastName")), ''), u.email)`;

@Injectable()
export class EventTeamService {
  constructor(private db: DatabaseService) {}

  private async rows(where: string, values: unknown[], limit = 500): Promise<EventTeamMember[]> {
    const result = await this.db.query(
      `SELECT u.id, ${NAME} AS nombre, u.email, u."campusId" AS campus_id, c.name AS campus, r.name AS rol,
              coalesce(to_jsonb(r.permissions), '[]'::jsonb) AS role_permissions, r."isActive" AS role_active,
              coalesce((SELECT array_agg(g.permission) FROM arm_app.user_permission_grants g WHERE g.user_id = u.id), '{}') AS grants
         FROM arm_app.users u
         LEFT JOIN arm_app.roles r ON r.id = u."roleId"
         LEFT JOIN arm_app.campuses c ON c.id = u."campusId"
        WHERE ${where}
        ORDER BY nombre LIMIT ${limit}`,
      values,
    );
    return result.rows.map((r: any) => {
      const rolePerms: string[] = r.role_active === false ? [] : (Array.isArray(r.role_permissions) ? r.role_permissions.map(String) : []);
      return {
        id: Number(r.id), nombre: String(r.nombre), email: String(r.email), campus: r.campus ?? null,
        campusId: r.campus_id == null ? null : Number(r.campus_id),
        nivel: levelOf((r.grants ?? []).map(String)), nivelPorRol: levelOf(rolePerms),
        rol: r.rol ?? null, esAdministrador: rolePerms.includes('*'),
      };
    });
  }

  /** El equipo: quienes tienen acceso dado aquí y quienes lo traen por su rol (sin administradores del sistema). */
  async members(actor: EventTeamActor) {
    const scope = teamScope(actor);
    const values: unknown[] = [JSON.stringify(EVENT_PERMISSIONS)];
    let where = `u.status = 'active' AND NOT coalesce(to_jsonb(r.permissions) @> '["*"]'::jsonb, false)
      AND (EXISTS (SELECT 1 FROM arm_app.user_permission_grants g WHERE g.user_id = u.id)
           OR (r."isActive" IS DISTINCT FROM false AND EXISTS (SELECT 1 FROM jsonb_array_elements_text(coalesce(to_jsonb(r.permissions), '[]'::jsonb)) p WHERE p IN (SELECT jsonb_array_elements_text($1::jsonb)) OR p = 'eventos:*')))`;
    if (!scope.full) { values.push(scope.campusId); where += ` AND u."campusId" = $2`; }
    const miembros = await this.rows(where, values);
    return { miembros, niveles: scope.levels, ambito: scope.full ? 'todos' : 'campus' };
  }

  /** Personas para sumar: busca por nombre o correo entre las cuentas activas (de su campus si administra un campus). */
  async candidates(actor: EventTeamActor, q: string) {
    const scope = teamScope(actor);
    const term = q.trim().toLowerCase();
    if (term.length < 2) return [];
    const values: unknown[] = [`%${term.replace(/[\\%_]/g, (m) => '\\' + m)}%`];
    let where = `u.status = 'active' AND (lower(${NAME}) LIKE $1 OR lower(u.email) LIKE $1)`;
    if (!scope.full) { values.push(scope.campusId); where += ` AND u."campusId" = $2`; }
    return this.rows(where, values, 10);
  }

  private async target(actor: EventTeamActor, userId: number) {
    const scope = teamScope(actor);
    const [t] = await this.rows('u.id = $1', [userId], 1);
    if (!t) throw new NotFoundException('Persona no encontrada');
    if (t.esAdministrador) throw new ConflictException('Es administrador del sistema: ya tiene acceso total a Eventos');
    if (!scope.full) {
      if (t.campusId !== scope.campusId) throw new ForbiddenException('Solo puedes sumar personas de tu campus');
      if (t.nivel && !scope.levels.includes(t.nivel)) throw new ForbiddenException('Esa persona tiene un nivel que solo cambia un administrador general de eventos');
    }
    return { scope, t };
  }

  /** Da (o cambia) el nivel de acceso de una persona. Reemplaza solo sus accesos de Eventos dados aquí. */
  async setLevel(actor: EventTeamActor, userId: number, level: EventTeamLevel) {
    if (!EVENT_TEAM_LEVELS[level]) throw new BadRequestException('Nivel no válido');
    const { scope, t } = await this.target(actor, userId);
    if (!scope.levels.includes(level)) throw new ForbiddenException('Ese nivel solo lo asigna un administrador general de eventos');
    if (level === 'campus' && t.campusId == null) throw new BadRequestException('La persona no tiene campus asignado: asígnale uno en Personas antes de darle este nivel');
    const user = (await this.db.query(`SELECT status FROM arm_app.users WHERE id = $1`, [userId])).rows[0];
    if (user?.status !== 'active') throw new BadRequestException('La cuenta no está activa');
    try {
      await this.db.transaction(async (client: any) => {
        await client.query(`DELETE FROM arm_app.user_permission_grants WHERE user_id = $1`, [userId]);
        for (const permission of EVENT_TEAM_LEVELS[level].permissions)
          await client.query(`INSERT INTO arm_app.user_permission_grants (user_id, permission, granted_by) VALUES ($1, $2, $3)`, [userId, permission, actor.sub]);
      });
    } catch (error) {
      if ((error as any)?.code === '42P01') throw new ServiceUnavailableException('Falta aplicar la migración del equipo de eventos');
      throw error;
    }
    return this.members(actor);
  }

  /** Quita el acceso dado aquí. Lo que traiga por su rol se mantiene. */
  async remove(actor: EventTeamActor, userId: number) {
    const { t } = await this.target(actor, userId);
    if (!t.nivel) throw new NotFoundException('Esa persona no tiene acceso dado desde el equipo de eventos');
    await this.db.query(`DELETE FROM arm_app.user_permission_grants WHERE user_id = $1`, [userId]);
    return this.members(actor);
  }
}
