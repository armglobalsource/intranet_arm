import { BadRequestException, ConflictException, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { DatabaseService } from '../common/database/database.service';
import { hasPermission } from '../common/permissions';

/**
 * Funciones por campus: qué hace una persona en los reportes de su campus. Se suman a su rol (no lo
 * reemplazan) y solo rigen mientras siga en ese campus. La persona queda en el campus que se le asigna:
 * de ahí salen los reportes que registra, aprueba y consulta.
 */
export const FUNCIONES = {
  registrar: ['encuentros:create', 'encuentros:view'],
  aprobar: ['encuentros:review'],
  conexion: ['conexion:report'],
  aprobarConexion: ['conexion:review'],
  ver: ['estadisticas:view'],
} as const;
export type Funcion = keyof typeof FUNCIONES;
export const FUNCION_KEYS = Object.keys(FUNCIONES) as Funcion[];
const PERMISSIONS = [...new Set(FUNCION_KEYS.flatMap((f) => [...FUNCIONES[f]]))];

export const funcionesDe = (permissions: string[]): Funcion[] => FUNCION_KEYS.filter((f) => FUNCIONES[f].every((p) => hasPermission(permissions, p)));

export interface PersonaCampus {
  id: number; nombre: string; email: string; campusId: number | null; campus: string | null; rol: string | null;
  /** Dadas aquí (se pueden cambiar o quitar). */
  funciones: Funcion[];
  /** Las que ya trae por su rol o por figurar como administrador en la ficha del campus. */
  porRol: Funcion[];
  /** Cambió de campus después de asignarla: sus funciones no rigen hasta volver a asignarla. */
  enPausa: boolean;
}

const LISTA = JSON.stringify(PERMISSIONS);

@Injectable()
export class CampusAccessService {
  constructor(private db: DatabaseService) {}

  private async guarded<T>(work: () => Promise<T>): Promise<T> {
    try { return await work(); } catch (error) {
      if ((error as any)?.code === '42P01') throw new ServiceUnavailableException('Las funciones por campus aún no están habilitadas. Falta aplicar la actualización de la base de datos');
      throw error;
    }
  }

  /** Quién hace qué en cada campus. No incluye administradores del sistema ni al equipo que ve todos los campus. */
  async list(): Promise<{ personas: PersonaCampus[]; campus: { id: number; nombre: string }[] }> {
    return this.guarded(async () => {
      const [people, campuses] = await Promise.all([
        this.db.query(
          `SELECT u.id, coalesce(nullif(trim(concat_ws(' ', u."firstName", u."lastName")), ''), u.email) AS nombre, u.email, r.name AS rol,
                  u."campusId" AS own_campus, a.campus_id, c.name AS campus, coalesce(a.permissions, '{}') AS permissions,
                  CASE WHEN r."isActive" IS NOT DISTINCT FROM false THEN '[]'::jsonb ELSE coalesce(to_jsonb(r.permissions), '[]'::jsonb) END AS role_permissions,
                  coalesce(to_jsonb(c."adminIds") @> to_jsonb(u.id), false) AS campus_admin
             FROM arm_app.users u
             LEFT JOIN arm_app.roles r ON r.id = u."roleId"
             LEFT JOIN (SELECT user_id, min(campus_id) AS campus_id, array_agg(permission) AS permissions FROM arm_app.campus_access GROUP BY user_id) a ON a.user_id = u.id
             LEFT JOIN arm_app.campuses c ON c.id = coalesce(a.campus_id, u."campusId")
            WHERE u.status = 'active' AND NOT coalesce(to_jsonb(r.permissions) @> '["*"]'::jsonb, false)
              AND (a.user_id IS NOT NULL
                   OR coalesce(to_jsonb(c."adminIds") @> to_jsonb(u.id), false)
                   OR (r."isActive" IS DISTINCT FROM false AND NOT coalesce(to_jsonb(r.permissions) @> '["estadisticas:viewAll"]'::jsonb, false)
                       AND EXISTS (SELECT 1 FROM jsonb_array_elements_text(coalesce(to_jsonb(r.permissions), '[]'::jsonb)) p WHERE $1::jsonb ? p OR p IN ('encuentros:*', 'conexion:*', 'estadisticas:*'))))
            ORDER BY nombre`, [LISTA]),
        this.db.query(`SELECT id, name FROM arm_app.campuses WHERE "isActive" IS DISTINCT FROM false ORDER BY name`),
      ]);
      return {
        campus: campuses.rows.map((c: any) => ({ id: Number(c.id), nombre: String(c.name) })),
        personas: people.rows.map((r: any) => {
          const role = funcionesDe((r.role_permissions ?? []).map(String));
          const porRol = FUNCION_KEYS.filter((f) => role.includes(f) || (r.campus_admin && (f === 'aprobar' || f === 'aprobarConexion')));
          const campusId = r.campus_id ?? r.own_campus;
          return {
            id: Number(r.id), nombre: String(r.nombre), email: String(r.email), rol: r.rol ?? null,
            campusId: campusId == null ? null : Number(campusId), campus: r.campus ?? null,
            funciones: funcionesDe((r.permissions ?? []).map(String)), porRol,
            enPausa: r.campus_id != null && String(r.campus_id) !== String(r.own_campus),
          };
        }).filter((p: PersonaCampus) => p.funciones.length || p.porRol.length),
      };
    });
  }

  /** Asigna a la persona a un campus con sus funciones. Reemplaza solo las que se dieron aquí. */
  async save(actorId: number, userId: number, campusId: number, funciones: Funcion[]) {
    const permissions = [...new Set(funciones.flatMap((f) => [...(FUNCIONES[f] ?? [])]))];
    if (!permissions.length) throw new BadRequestException('Elige al menos una función');
    await this.guarded(() => this.db.transaction(async (client: any) => {
      const user = (await client.query(
        `SELECT u.id, u.status, u."campusId", (SELECT coalesce(to_jsonb(r.permissions) @> '["*"]'::jsonb, false) FROM arm_app.roles r WHERE r.id = u."roleId") AS admin
           FROM arm_app.users u WHERE u.id = $1 FOR UPDATE`, [userId])).rows[0];
      if (!user) throw new NotFoundException('Persona no encontrada');
      if (user.status !== 'active') throw new BadRequestException('La cuenta no está activa');
      if (user.admin) throw new ConflictException('Es administrador del sistema: ya tiene acceso a todos los campus');
      const campus = (await client.query(`SELECT id FROM arm_app.campuses WHERE id = $1 AND "isActive" IS DISTINCT FROM false`, [campusId])).rows[0];
      if (!campus) throw new BadRequestException('Elige un campus activo');
      if (String(user.campusId) !== String(campusId)) await client.query('UPDATE arm_app.users SET "campusId" = $2, "updatedAt" = now() WHERE id = $1', [userId, campusId]);
      await client.query('DELETE FROM arm_app.campus_access WHERE user_id = $1', [userId]);
      await client.query('INSERT INTO arm_app.campus_access (user_id, campus_id, permission, granted_by) SELECT $1, $2, p, $4 FROM unnest($3::text[]) p', [userId, campusId, permissions, actorId]);
    }));
    return this.list();
  }

  /** Quita las funciones dadas aquí. La persona conserva su rol y su campus. */
  async remove(userId: number) {
    const result = await this.guarded(() => this.db.query('DELETE FROM arm_app.campus_access WHERE user_id = $1', [userId]));
    if (!result.rowCount) throw new NotFoundException('Esa persona no tiene funciones dadas desde aquí');
    return this.list();
  }
}
