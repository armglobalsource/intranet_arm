import { BadRequestException, ConflictException, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { DatabaseService } from '../common/database/database.service';

/**
 * Equipo de Estadísticas: las personas con el rol que administra el módulo (ver todos los campus,
 * corregir reportes subidos y escribir notas de contexto). Dar o quitar acceso es asignar ese rol,
 * sin entrar a Roles y permisos.
 */
export interface TeamMember { id: number; nombre: string; email: string; campus: string | null; estado: string }
export interface TeamCandidate extends TeamMember { rol: string | null; esAdministrador: boolean; enEquipo: boolean; campusId: number | null }

const MANAGE = '["estadisticas:manage"]';
const ALL = '["*"]';

@Injectable()
export class StatisticsTeamService {
  constructor(private db: DatabaseService) {}

  /** Rol del equipo: el que tiene «estadisticas:manage» sin ser administrador total (prefiere «Estadísticas»). */
  async role(): Promise<{ id: number; name: string } | null> {
    const row = (await this.db.query(
      `SELECT id, name FROM arm_app.roles
        WHERE to_jsonb(permissions) @> $1::jsonb AND NOT to_jsonb(permissions) @> $2::jsonb AND "isActive" IS DISTINCT FROM false
        ORDER BY (lower(name) = 'estadísticas') DESC, id LIMIT 1`,
      [MANAGE, ALL],
    )).rows[0];
    return row ? { id: Number(row.id), name: String(row.name) } : null;
  }

  private member(r: any): TeamMember {
    return { id: Number(r.id), nombre: `${r.firstName ?? ''} ${r.lastName ?? ''}`.trim() || r.email, email: r.email, campus: r.campus ?? null, estado: r.status };
  }

  async members() {
    const role = await this.role();
    if (!role) return { rol: null, miembros: [] as TeamMember[] };
    const rows = (await this.db.query(
      `SELECT u.id, u."firstName", u."lastName", u.email, u.status, c.name AS campus
         FROM arm_app.users u LEFT JOIN arm_app.campuses c ON c.id = u."campusId"
        WHERE u."roleId" = $1 ORDER BY u."firstName", u."lastName"`,
      [role.id],
    )).rows;
    return { rol: role.name, miembros: rows.map((r: any) => this.member(r)) };
  }

  /** Personas para agregar: busca por nombre o correo entre las cuentas activas. */
  async candidates(q: string): Promise<TeamCandidate[]> {
    const term = q.trim().toLowerCase();
    if (term.length < 2) return [];
    const role = await this.role();
    const like = `%${term.replace(/[\\%_]/g, (m) => '\\' + m)}%`;
    const rows = (await this.db.query(
      `SELECT u.id, u."firstName", u."lastName", u.email, u.status, u."campusId" AS campus_id, c.name AS campus, r.name AS rol, r.id AS role_id,
              coalesce(to_jsonb(r.permissions) @> $2::jsonb, false) AS admin
         FROM arm_app.users u
         LEFT JOIN arm_app.roles r ON r.id = u."roleId"
         LEFT JOIN arm_app.campuses c ON c.id = u."campusId"
        WHERE u.status = 'active'
          AND (lower(coalesce(u."firstName",'') || ' ' || coalesce(u."lastName",'')) LIKE $1 OR lower(u.email) LIKE $1)
        ORDER BY u."firstName", u."lastName" LIMIT 10`,
      [like, ALL],
    )).rows;
    return rows.map((r: any) => ({ ...this.member(r), rol: r.rol ?? null, esAdministrador: !!r.admin, enEquipo: !!role && Number(r.role_id) === role.id, campusId: r.campus_id == null ? null : Number(r.campus_id) }));
  }

  async add(userId: number) {
    const role = await this.role();
    if (!role) throw new ServiceUnavailableException('Falta el rol del equipo de Estadísticas. Aplica la migración del módulo.');
    const target = (await this.db.query(
      `SELECT u.id, u.status, u."roleId", coalesce(to_jsonb(r.permissions) @> $2::jsonb, false) AS admin
         FROM arm_app.users u LEFT JOIN arm_app.roles r ON r.id = u."roleId" WHERE u.id = $1`,
      [userId, ALL],
    )).rows[0];
    if (!target) throw new NotFoundException('Persona no encontrada');
    if (target.status !== 'active') throw new BadRequestException('La cuenta no está activa');
    // Quien ya tiene acceso total no se cambia: perdería el resto de sus permisos.
    if (target.admin) throw new ConflictException('Es administrador del sistema: ya tiene acceso total a Estadísticas');
    if (Number(target.roleId) !== role.id) await this.db.query('UPDATE arm_app.users SET "roleId" = $2, "updatedAt" = now() WHERE id = $1', [userId, role.id]);
    return this.members();
  }

  /** Quita el acceso: la persona vuelve al rol básico de usuario. */
  async remove(userId: number) {
    const role = await this.role();
    if (!role) throw new NotFoundException('No hay equipo configurado');
    const basic = (await this.db.query(`SELECT id FROM arm_app.roles WHERE name = 'user' LIMIT 1`)).rows[0];
    if (!basic) throw new ServiceUnavailableException('No existe el rol básico de usuario');
    const result = await this.db.query('UPDATE arm_app.users SET "roleId" = $3, "updatedAt" = now() WHERE id = $1 AND "roleId" = $2', [userId, role.id, Number(basic.id)]);
    if (!result.rowCount) throw new NotFoundException('Esa persona no está en el equipo de Estadísticas');
    return this.members();
  }
}
