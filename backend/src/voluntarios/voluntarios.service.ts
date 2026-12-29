import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException, Optional, ServiceUnavailableException } from '@nestjs/common';
import { PostgresArmCatalogosService } from '../arm-catalogos/postgres-arm-catalogos.service';
import { PostgresCampusService } from '../campus/postgres-campus.service';
import { DatabaseService } from '../common/database/database.service';
import type { SqlConnection } from '../common/database/identity-sql';
import { nowInSantiago } from '../encuentros/encuentros.pending';
import { shiftDay, validDay } from '../estadisticas/statistics-range';
import { mondayOf } from '../estadisticas/weekly-report';
import { PostgresNotificationsService } from '../notifications/postgres-notifications.service';
import type { ActualizarEquipoDto, CrearEquipoDto, DisponibilidadVoluntarioDto, GuardarConvocatoriaDto, ResponderConvocatoriaDto, ResponsableDto } from './dto/voluntarios.dto';
import { administra, encuentroId, encuentrosDe, fechaLarga, nivelEn, veTodo, type CampusVoluntarios, type Encuentro, type Nivel, type VoluntariosUser } from './voluntarios.rules';

const LINK = '/dashboard/voluntarios';
const PENDIENTE = 'El módulo de Voluntarios aún no está habilitado. Falta aplicar la actualización de la base de datos.';
/** Semanas que un voluntario puede responder por adelantado (la actual y las siguientes). */
const SEMANAS = 5;
/** Hasta cuándo se puede preparar una convocatoria. */
const MAX_ADELANTO = 26 * 7;
const NOMBRE = `coalesce(nullif(trim(concat_ws(' ', u."firstName", u."lastName")), ''), u.email)`;
const code = (err: unknown) => (err as { code?: string })?.code;

interface Equipo { id: string; campusId: number; nombre: string; area: string | null; activo: boolean }
interface Contexto { equipo: Equipo; campus: CampusVoluntarios; nivel: Nivel | null; lidera: boolean }

@Injectable()
export class VoluntariosService {
  private readonly logger = new Logger(VoluntariosService.name);
  constructor(
    private db: DatabaseService,
    private campuses: PostgresCampusService,
    private catalogos: PostgresArmCatalogosService,
    @Optional() private notifications?: PostgresNotificationsService,
  ) {}

  // ── Apoyo ─────────────────────────────────────────────────────────────────

  private async guarded<T>(work: () => Promise<T>): Promise<T> {
    try { return await work(); } catch (err) {
      if (code(err) === '42P01') throw new ServiceUnavailableException(PENDIENTE);
      if (code(err) === '23505') throw new ConflictException('Ya existe un equipo activo con ese nombre en el campus');
      throw err;
    }
  }
  private rows(sql: string, values: unknown[], db: SqlConnection = this.db): Promise<any[]> {
    return this.guarded(async () => (await db.query(sql, values)).rows);
  }
  /** Los avisos nunca impiden guardar. */
  private async avisar(ids: number[], title: string, body: string) {
    if (!ids.length) return;
    try { await this.notifications?.createForUsers([...new Set(ids)], { title, body, link: LINK }); }
    catch (err) { this.logger.warn(`No se pudieron enviar los avisos: ${(err as Error).message}`); }
  }
  private hoy() { return nowInSantiago().date; }
  private lunes(semana?: string) {
    if (!semana || !validDay(semana)) throw new BadRequestException('Elige una semana válida');
    return mondayOf(semana);
  }
  private async activos(): Promise<CampusVoluntarios[]> {
    return ((await this.campuses.findAll()) as any[]).filter((c) => c.isActive !== false).map((c) => ({ ...c, id: Number(c.id) }));
  }
  /** Equipos de la persona. Si cambia de campus en su perfil dejan de regir, y con ellos su liderazgo. */
  private async misEquipos(userId: number) {
    return (await this.rows(
      `SELECT t.id, t.name, t.campus_id, m.role FROM arm_app.volunteer_members m
         JOIN arm_app.volunteer_teams t ON t.id = m.team_id AND t.is_active
         JOIN arm_app.users u ON u.id = m.user_id AND u."campusId" = t.campus_id
        WHERE m.user_id = $1 ORDER BY t.name`, [userId],
    )).map((r) => ({ id: String(r.id), nombre: String(r.name), campusId: Number(r.campus_id), rol: r.role as 'lider' | 'voluntario' }));
  }
  private async enCampus(user: VoluntariosUser, campusId: number) {
    const [campuses, mios] = await Promise.all([this.activos(), this.misEquipos(Number(user.sub))]);
    const campus = campuses.find((c) => c.id === campusId);
    const lidera = mios.filter((e) => e.rol === 'lider' && e.campusId === campusId).map((e) => e.id);
    const nivel = campus ? nivelEn(user, campus, lidera.length > 0) : null;
    if (!campus || !nivel) throw new ForbiddenException('No gestionas voluntarios en este campus');
    return { campus, nivel, lidera };
  }
  private async enEquipo(user: VoluntariosUser, equipoId: string): Promise<Contexto> {
    const r = (await this.rows('SELECT id, campus_id, name, area_key, is_active FROM arm_app.volunteer_teams WHERE id = $1', [equipoId]))[0];
    if (!r) throw new NotFoundException('Equipo no encontrado');
    const equipo: Equipo = { id: String(r.id), campusId: Number(r.campus_id), nombre: r.name, area: r.area_key ?? null, activo: r.is_active };
    const { campus, nivel, lidera } = await this.enCampus(user, equipo.campusId);
    const propio = lidera.includes(equipo.id);
    if (!veTodo(nivel) && !propio) throw new ForbiddenException('No tienes acceso a este equipo');
    return { equipo, campus, nivel, lidera: propio };
  }
  private async administrado(user: VoluntariosUser, equipoId: string) {
    const ctx = await this.enEquipo(user, equipoId);
    if (!administra(ctx.nivel)) throw new ForbiddenException('Solo el administrador del campus asigna personas y equipos');
    return ctx;
  }
  private async convocable(user: VoluntariosUser, equipoId: string) {
    const ctx = await this.enEquipo(user, equipoId);
    if (!administra(ctx.nivel) && !ctx.lidera) throw new ForbiddenException('Solo el líder del equipo o el administrador del campus preparan la convocatoria');
    if (!ctx.equipo.activo) throw new ConflictException('El equipo está archivado');
    return ctx;
  }

  // ── Inicio ────────────────────────────────────────────────────────────────

  /** Qué ve cada persona al entrar: sus equipos, los campus que gestiona y lo que le falta responder. */
  async inicio(user: VoluntariosUser) {
    const [campuses, equipos, pendientes] = await Promise.all([
      this.activos(), this.misEquipos(Number(user.sub)),
      this.rows(
        `SELECT count(*)::int AS n FROM arm_app.volunteer_assignments a
           JOIN arm_app.volunteer_calls c ON c.id = a.call_id AND c.status = 'publicada'
           JOIN arm_app.volunteer_teams t ON t.id = c.team_id AND t.is_active
          WHERE a.user_id = $1 AND a.status = 'pendiente' AND a.service_date >= $2`, [Number(user.sub), this.hoy()]),
    ]);
    return {
      hoy: this.hoy(), semana: mondayOf(this.hoy()), porResponder: Number(pendientes[0]?.n ?? 0),
      equipos: equipos.map((e) => ({ ...e, campus: campuses.find((c) => c.id === e.campusId)?.name ?? '' })),
      campuses: campuses.flatMap((c) => {
        const nivel = nivelEn(user, c, equipos.some((e) => e.rol === 'lider' && e.campusId === c.id));
        return nivel ? [{ id: c.id, nombre: c.name, nivel }] : [];
      }),
    };
  }

  // ── Campus, equipos y personas ────────────────────────────────────────────

  async campus(user: VoluntariosUser, campusId: number) {
    const { campus, nivel, lidera } = await this.enCampus(user, campusId);
    const ids = (v: unknown) => (Array.isArray(v) ? v.map(Number).filter(Number.isSafeInteger) : []);
    const admins = ids(campus.adminIds), pastores = ids(campus.pastorIds);
    const [equipos, miembros, responsables, areas, libres] = await Promise.all([
      this.rows('SELECT id, name, area_key FROM arm_app.volunteer_teams WHERE campus_id = $1 AND is_active ORDER BY name', [campusId]),
      this.rows(
        `SELECT m.team_id, m.role, u.id, ${NOMBRE} AS nombre, u.email, concat_ws(' ', nullif(u."phoneCountryCode", ''), nullif(u.phone, '')) AS telefono,
                (u.status = 'active' AND u."campusId" IS NOT DISTINCT FROM t.campus_id) AS vigente
           FROM arm_app.volunteer_members m JOIN arm_app.volunteer_teams t ON t.id = m.team_id JOIN arm_app.users u ON u.id = m.user_id
          WHERE t.campus_id = $1 AND t.is_active ORDER BY nombre`, [campusId]),
      this.rows(`SELECT u.id, ${NOMBRE} AS nombre, u.email FROM arm_app.users u WHERE u.id = ANY($1::bigint[]) ORDER BY nombre`, [[...admins, ...pastores]]),
      this.catalogos.findActive('voluntarios'),
      administra(nivel) ? this.rows(
        `SELECT count(*)::int AS total, (count(*) FILTER (WHERE u."servingStatus" IN ('yes', 'interested')))::int AS interesados FROM arm_app.users u
          WHERE u.status = 'active' AND u."campusId" = $1 AND NOT EXISTS (
            SELECT 1 FROM arm_app.volunteer_members m JOIN arm_app.volunteer_teams t ON t.id = m.team_id AND t.is_active WHERE m.user_id = u.id AND t.campus_id = $1)`, [campusId]) : [],
    ]);
    // Teléfono y correo: quien administra el campus o lidera ese equipo. El pastor ve nombres.
    const persona = (r: any, contacto: boolean) => ({
      id: Number(r.id), nombre: String(r.nombre), vigente: r.vigente !== false,
      email: contacto ? String(r.email) : null, telefono: contacto && r.telefono ? String(r.telefono) : null,
    });
    const de = (lista: number[]) => responsables.filter((r) => lista.includes(Number(r.id))).map((r) => persona(r, administra(nivel)));
    return {
      campus: { id: campus.id, nombre: campus.name, conHorarios: !!campus.schedules?.length }, nivel,
      puede: { administrar: administra(nivel), nombrarResponsables: nivel === 'total' },
      responsables: { admins: de(admins), pastores: de(pastores) },
      areas: areas.map((a) => ({ key: a.key, label: a.label })),
      sinEquipo: libres[0] ? { total: Number(libres[0].total), interesados: Number(libres[0].interesados) } : null,
      equipos: equipos.filter((e) => veTodo(nivel) || lidera.includes(String(e.id))).map((e) => {
        const contacto = administra(nivel) || lidera.includes(String(e.id));
        const suyos = miembros.filter((m) => m.team_id === e.id);
        return {
          id: String(e.id), nombre: String(e.name), area: e.area_key ?? null, lidero: lidera.includes(String(e.id)),
          lideres: suyos.filter((m) => m.role === 'lider').map((m) => persona(m, contacto)),
          voluntarios: suyos.filter((m) => m.role === 'voluntario').map((m) => persona(m, contacto)),
        };
      }),
    };
  }

  /** Personas registradas para asignar, con lo que respondieron al registrarse. */
  async personas(user: VoluntariosUser, campusId: number, sinCampus: boolean) {
    const { nivel } = await this.enCampus(user, campusId);
    if (!administra(nivel)) throw new ForbiddenException('Solo el administrador del campus ve a todas las personas del campus');
    if (sinCampus && nivel !== 'total') throw new ForbiddenException('Solo un administrador del sistema asigna personas sin campus');
    const rows = await this.rows(
      `SELECT u.id, ${NOMBRE} AS nombre, u.email, u."servingStatus" AS sirve, u."otherAreaText" AS otra,
              CASE WHEN jsonb_typeof(to_jsonb(u."interestAreas")) = 'array' THEN to_jsonb(u."interestAreas") ELSE '[]'::jsonb END AS areas,
              coalesce((SELECT jsonb_agg(jsonb_build_object('id', t.id, 'nombre', t.name, 'rol', m.role) ORDER BY t.name)
                 FROM arm_app.volunteer_members m JOIN arm_app.volunteer_teams t ON t.id = m.team_id AND t.is_active
                WHERE m.user_id = u.id AND t.campus_id = $1), '[]'::jsonb) AS equipos
         FROM arm_app.users u WHERE u.status = 'active' AND ${sinCampus ? 'u."campusId" IS NULL AND $1::bigint IS NOT NULL' : 'u."campusId" = $1'}
        ORDER BY nombre LIMIT 2000`, [campusId]);
    return rows.map((r) => ({
      id: Number(r.id), nombre: String(r.nombre), email: String(r.email), sirve: r.sirve ?? null, equipos: r.equipos,
      // «Otros» se reemplaza por lo que la persona escribió.
      areas: (r.areas as unknown[]).map(String).map((a) => (a === 'Otros' && r.otra ? String(r.otra) : a)),
    }));
  }

  /** Busca entre todas las cuentas activas para nombrar administradores y pastores. */
  async buscar(user: VoluntariosUser, q: string) {
    if (!(user.permissions ?? []).includes('*')) throw new ForbiddenException('Solo un administrador del sistema nombra responsables de campus');
    const term = q.trim().toLowerCase();
    if (term.length < 2) return [];
    return (await this.rows(
      `SELECT u.id, ${NOMBRE} AS nombre, u.email, c.name AS campus FROM arm_app.users u LEFT JOIN arm_app.campuses c ON c.id = u."campusId"
        WHERE u.status = 'active' AND (lower(${NOMBRE}) LIKE $1 OR lower(u.email) LIKE $1) ORDER BY nombre LIMIT 10`,
      [`%${term.replace(/[\\%_]/g, (m) => '\\' + m)}%`],
    )).map((r) => ({ id: Number(r.id), nombre: String(r.nombre), email: String(r.email), campus: r.campus ?? null }));
  }

  /** Nombra o retira a un administrador o pastor. Usa la misma ficha del campus que revisa los reportes. */
  async responsable(user: VoluntariosUser, campusId: number, dto: ResponsableDto) {
    const { campus, nivel } = await this.enCampus(user, campusId);
    if (nivel !== 'total') throw new ForbiddenException('Solo un administrador del sistema nombra responsables de campus');
    const columna = dto.tipo === 'admin' ? '"adminIds"' : '"pastorIds"';
    const cambio = await this.db.transaction(async (client) => {
      const actual = (await client.query(`SELECT ${columna} AS ids FROM arm_app.campuses WHERE id = $1 FOR UPDATE`, [campusId])).rows[0];
      const ids: number[] = (Array.isArray(actual?.ids) ? actual.ids : []).map(Number);
      if (dto.activo === ids.includes(dto.personaId)) return false;
      if (dto.activo) {
        const cuenta = (await client.query('SELECT status FROM arm_app.users WHERE id = $1', [dto.personaId])).rows[0];
        if (cuenta?.status !== 'active') throw new BadRequestException('Elige una persona con cuenta activa');
      }
      const nuevos = dto.activo ? [...ids, dto.personaId] : ids.filter((id) => id !== dto.personaId);
      await client.query(`UPDATE arm_app.campuses SET ${columna} = $2, "updatedAt" = now() WHERE id = $1`, [campusId, JSON.stringify(nuevos)]);
      return true;
    });
    if (cambio && dto.activo) await this.avisar([dto.personaId], `Eres ${dto.tipo === 'admin' ? 'administrador' : 'pastor'} de campus en ${campus.name}`,
      dto.tipo === 'admin' ? 'Ya puedes crear equipos de voluntarios y asignar a sus líderes.' : 'Ya puedes ver los equipos de voluntarios y quién sirve cada semana.');
    return this.campus(user, campusId);
  }

  private async areaValida(area: string | null | undefined) {
    if (!area) return null;
    if (!(await this.catalogos.findActive('voluntarios')).some((a) => a.key === area)) throw new BadRequestException('Elige un área del catálogo');
    return area;
  }
  private nombreValido(nombre: string) {
    const limpio = nombre.replace(/\s+/g, ' ').trim();
    if (limpio.length < 2) throw new BadRequestException('Escribe el nombre del equipo');
    return limpio;
  }

  async crearEquipo(user: VoluntariosUser, dto: CrearEquipoDto) {
    const { nivel } = await this.enCampus(user, dto.campusId);
    if (!administra(nivel)) throw new ForbiddenException('Solo el administrador del campus crea equipos');
    const nombre = this.nombreValido(dto.nombre), area = await this.areaValida(dto.area);
    await this.rows('INSERT INTO arm_app.volunteer_teams (campus_id, name, area_key, created_by) VALUES ($1, $2, $3, $4)', [dto.campusId, nombre, area, Number(user.sub)]);
    return this.campus(user, dto.campusId);
  }

  async actualizarEquipo(user: VoluntariosUser, equipoId: string, dto: ActualizarEquipoDto) {
    const { equipo } = await this.administrado(user, equipoId);
    const nombre = dto.nombre === undefined ? equipo.nombre : this.nombreValido(dto.nombre);
    const area = dto.area === undefined || dto.area === equipo.area ? equipo.area : await this.areaValida(dto.area);
    await this.rows('UPDATE arm_app.volunteer_teams SET name = $2, area_key = $3, is_active = $4, updated_at = now() WHERE id = $1', [equipoId, nombre, area, dto.activo ?? equipo.activo]);
    return this.campus(user, equipo.campusId);
  }

  /** Suma a la persona al equipo o cambia su rol en él. */
  async asignar(user: VoluntariosUser, equipoId: string, personaId: number, rol: 'lider' | 'voluntario') {
    const { equipo, campus, nivel } = await this.administrado(user, equipoId);
    if (!equipo.activo) throw new ConflictException('El equipo está archivado');
    const cambio = await this.guarded(() => this.db.transaction(async (client) => {
      const persona = (await client.query('SELECT status, "campusId" FROM arm_app.users WHERE id = $1 FOR UPDATE', [personaId])).rows[0];
      if (!persona) throw new NotFoundException('Persona no encontrada');
      if (persona.status !== 'active') throw new BadRequestException('La cuenta no está activa');
      if (persona.campusId == null && nivel === 'total') {
        await client.query('UPDATE arm_app.users SET "campusId" = $2, "updatedAt" = now() WHERE id = $1', [personaId, equipo.campusId]);
      } else if (String(persona.campusId) !== String(equipo.campusId)) throw new BadRequestException(`La persona no pertenece a ${campus.name}. Primero cambia el campus en su perfil`);
      const antes = (await client.query('SELECT role FROM arm_app.volunteer_members WHERE team_id = $1 AND user_id = $2', [equipoId, personaId])).rows[0]?.role;
      await client.query(
        `INSERT INTO arm_app.volunteer_members (team_id, user_id, role, added_by) VALUES ($1, $2, $3, $4)
         ON CONFLICT (team_id, user_id) DO UPDATE SET role = excluded.role`, [equipoId, personaId, rol, Number(user.sub)]);
      return antes !== rol;
    }));
    if (cambio && personaId !== Number(user.sub)) await this.avisar([personaId], rol === 'lider' ? `Lideras el equipo ${equipo.nombre}` : `Eres parte del equipo ${equipo.nombre}`,
      rol === 'lider' ? 'Ya puedes pedir disponibilidad y convocar a tus voluntarios.' : 'Marca qué días puedes servir.');
    return this.campus(user, equipo.campusId);
  }

  /** Saca a la persona del equipo y de sus próximas convocatorias. Lo ya servido se conserva. */
  async quitar(user: VoluntariosUser, equipoId: string, personaId: number) {
    const { equipo } = await this.administrado(user, equipoId);
    await this.guarded(() => this.db.transaction(async (client) => {
      const { rowCount } = await client.query('DELETE FROM arm_app.volunteer_members WHERE team_id = $1 AND user_id = $2', [equipoId, personaId]);
      if (!rowCount) throw new NotFoundException('Esa persona no está en el equipo');
      await client.query(
        `DELETE FROM arm_app.volunteer_assignments a USING arm_app.volunteer_calls c
          WHERE c.id = a.call_id AND c.team_id = $1 AND a.user_id = $2 AND a.service_date >= $3`, [equipoId, personaId, this.hoy()]);
    }));
    return this.campus(user, equipo.campusId);
  }

  // ── Convocatoria semanal ──────────────────────────────────────────────────

  /** Resumen de la semana por equipo: cuántos sirven, cuántos confirmaron y cuántos no han respondido. */
  async semanaCampus(user: VoluntariosUser, campusId: number, semanaText?: string) {
    const semana = this.lunes(semanaText), hasta = shiftDay(semana, 6);
    const { campus, nivel, lidera } = await this.enCampus(user, campusId);
    const equipos = await this.rows(
      `SELECT t.id, t.name, t.area_key, c.status,
              (SELECT count(*)::int FROM arm_app.volunteer_members m JOIN arm_app.users u ON u.id = m.user_id AND u.status = 'active' AND u."campusId" = t.campus_id WHERE m.team_id = t.id) AS personas,
              (SELECT count(DISTINCT a.user_id)::int FROM arm_app.volunteer_assignments a WHERE a.call_id = c.id AND a.status <> 'rechazado') AS sirven,
              (SELECT count(*)::int FROM arm_app.volunteer_assignments a WHERE a.call_id = c.id AND a.status = 'confirmado') AS confirmados,
              (SELECT count(*)::int FROM arm_app.volunteer_assignments a WHERE a.call_id = c.id AND a.status = 'pendiente') AS pendientes,
              (SELECT count(*)::int FROM arm_app.volunteer_assignments a WHERE a.call_id = c.id AND a.status = 'rechazado') AS rechazados
         FROM arm_app.volunteer_teams t LEFT JOIN arm_app.volunteer_calls c ON c.team_id = t.id AND c.week_start = $2
        WHERE t.campus_id = $1 AND t.is_active ORDER BY t.name`, [campusId, semana]);
    return {
      campus: { id: campus.id, nombre: campus.name, conHorarios: !!campus.schedules?.length }, semana: { desde: semana, hasta }, nivel,
      equipos: equipos.filter((e) => veTodo(nivel) || lidera.includes(String(e.id))).map((e) => ({
        id: String(e.id), nombre: String(e.name), area: e.area_key ?? null, estado: (e.status ?? null) as 'borrador' | 'publicada' | null,
        personas: e.personas, sirven: e.sirven, confirmados: e.confirmados, pendientes: e.pendientes, rechazados: e.rechazados,
      })),
    };
  }

  /** La planilla del equipo: cada persona, cuándo puede y dónde sirve. */
  async semanaEquipo(user: VoluntariosUser, equipoId: string, semanaText?: string) {
    const semana = this.lunes(semanaText), hasta = shiftDay(semana, 6);
    const { equipo, campus, nivel, lidera } = await this.enEquipo(user, equipoId);
    const editar = equipo.activo && (administra(nivel) || lidera);
    const [llamado, miembros, asignadas, respuestas] = await Promise.all([
      this.rows('SELECT status, message, asked_at, published_at, version FROM arm_app.volunteer_calls WHERE team_id = $1 AND week_start = $2', [equipoId, semana]),
      this.rows(
        `SELECT u.id, ${NOMBRE} AS nombre, m.role, concat_ws(' ', nullif(u."phoneCountryCode", ''), nullif(u.phone, '')) AS telefono
           FROM arm_app.volunteer_members m JOIN arm_app.users u ON u.id = m.user_id AND u.status = 'active' AND u."campusId" = $2
          WHERE m.team_id = $1 ORDER BY m.role, nombre`, [equipoId, equipo.campusId]),
      // Las de este equipo y, de otros equipos, solo las ya publicadas (para no convocar dos veces).
      this.rows(
        `SELECT a.user_id, a.service_date::text AS fecha, a.slot_key, a.slot_label, a.slot_hours, a.status, a.reason, c.team_id, t.name AS equipo, ${NOMBRE} AS nombre
           FROM arm_app.volunteer_assignments a JOIN arm_app.volunteer_calls c ON c.id = a.call_id JOIN arm_app.volunteer_teams t ON t.id = c.team_id JOIN arm_app.users u ON u.id = a.user_id
          WHERE c.week_start = $2 AND t.campus_id = $3 AND (c.team_id = $1 OR (t.is_active AND c.status = 'publicada' AND a.status <> 'rechazado'))`, [equipoId, semana, equipo.campusId]),
      this.rows(
        `SELECT v.user_id, v.service_date::text AS fecha, v.slot_key, v.available FROM arm_app.volunteer_availability v
          WHERE v.campus_id = $1 AND v.service_date BETWEEN $2 AND $3 AND v.user_id IN (SELECT user_id FROM arm_app.volunteer_members WHERE team_id = $4)`, [equipo.campusId, semana, hasta, equipoId]),
    ]);
    const propias = asignadas.filter((a) => a.team_id === equipoId), ajenas = asignadas.filter((a) => a.team_id !== equipoId);
    const slot = (r: any) => encuentroId(r.fecha, r.slot_key);
    const encuentros: Encuentro[] = encuentrosDe(campus, semana);
    for (const a of propias) if (!encuentros.some((e) => e.id === slot(a))) encuentros.push({ id: slot(a), fecha: a.fecha, clave: a.slot_key, etiqueta: a.slot_label, horas: a.slot_hours });
    encuentros.sort((a, b) => a.fecha.localeCompare(b.fecha) || a.horas.localeCompare(b.horas));
    // Quien ya no está en el equipo sigue apareciendo en las semanas que sirvió.
    const gente = [
      ...miembros.map((m) => ({ id: Number(m.id), nombre: String(m.nombre), rol: m.role as string | null, telefono: editar && m.telefono ? String(m.telefono) : null })),
      ...propias.filter((a, i) => !miembros.some((m) => String(m.id) === String(a.user_id)) && propias.findIndex((b) => b.user_id === a.user_id) === i)
        .map((a) => ({ id: Number(a.user_id), nombre: String(a.nombre), rol: null, telefono: null })),
    ];
    const de = (lista: any[], id: number) => lista.filter((r) => Number(r.user_id) === id);
    const c = llamado[0];
    return {
      equipo: { id: equipo.id, nombre: equipo.nombre }, campus: { id: campus.id, nombre: campus.name },
      semana: { desde: semana, hasta }, hoy: this.hoy(), encuentros, puede: { editar },
      convocatoria: c ? {
        estado: c.status as 'borrador' | 'publicada', mensaje: String(c.message), version: Number(c.version),
        pedida: c.asked_at ? new Date(c.asked_at).toISOString() : null, publicada: c.published_at ? new Date(c.published_at).toISOString() : null,
      } : null,
      personas: gente.map((p) => ({
        ...p,
        disponibilidad: Object.fromEntries(de(respuestas, p.id).map((r) => [slot(r), r.available as boolean])),
        asignaciones: Object.fromEntries(de(propias, p.id).map((r) => [slot(r), { estado: r.status as 'pendiente' | 'confirmado' | 'rechazado', motivo: (r.reason ?? null) as string | null }])),
        otros: Object.fromEntries(de(ajenas, p.id).map((r) => [slot(r), String(r.equipo)])),
      })),
    };
  }

  private abierta(semana: string) {
    const hoy = this.hoy();
    if (shiftDay(semana, 6) < hoy) throw new BadRequestException('Esa semana ya pasó');
    if (semana > shiftDay(hoy, MAX_ADELANTO)) throw new BadRequestException('Elige una semana más cercana');
    return hoy;
  }

  /** Avisa a quienes aún no responden cuándo pueden servir esa semana. */
  async pedirDisponibilidad(user: VoluntariosUser, equipoId: string, semanaText: string) {
    const semana = this.lunes(semanaText), hoy = this.abierta(semana);
    if (semana > shiftDay(mondayOf(hoy), 7 * (SEMANAS - 1))) throw new BadRequestException(`Los voluntarios pueden responder hasta ${SEMANAS - 1} semanas antes`);
    const { equipo } = await this.convocable(user, equipoId);
    const planilla = await this.semanaEquipo(user, equipoId, semana);
    const futuros = planilla.encuentros.filter((e) => e.fecha >= hoy);
    if (!futuros.length) throw new BadRequestException('No quedan encuentros esa semana. Revisa los horarios del campus');
    const faltan = planilla.personas.filter((p) => p.rol && futuros.some((e) => p.disponibilidad[e.id] === undefined && !p.asignaciones[e.id]));
    if (!faltan.length) throw new ConflictException('Todos ya respondieron');
    // Un aviso por hora como máximo.
    const marcada = await this.rows(
      `INSERT INTO arm_app.volunteer_calls AS c (team_id, week_start, asked_at, updated_by, version) VALUES ($1, $2, now(), $3, 0)
       ON CONFLICT (team_id, week_start) DO UPDATE SET asked_at = now(), updated_by = excluded.updated_by, updated_at = now()
         WHERE c.asked_at IS NULL OR c.asked_at < now() - interval '1 hour' RETURNING id`, [equipoId, semana, Number(user.sub)]);
    if (!marcada.length) throw new ConflictException('Ya enviaste este aviso hace menos de una hora');
    await this.avisar(faltan.map((p) => p.id), `¿Cuándo puedes servir en ${equipo.nombre}?`, `Responde tu disponibilidad para la semana del ${fechaLarga(semana)}.`);
    return { ...(await this.semanaEquipo(user, equipoId, semana)), avisados: faltan.length };
  }

  /** Guarda quién sirve en cada encuentro. Al publicar (o cambiar una publicada) avisa solo a quienes cambian. */
  async guardar(user: VoluntariosUser, equipoId: string, dto: GuardarConvocatoriaDto) {
    const semana = this.lunes(dto.semana), hoy = this.abierta(semana);
    const { equipo, campus } = await this.convocable(user, equipoId);
    const encuentros = new Map(encuentrosDe(campus, semana).map((e) => [e.id, e]));
    const pedidas = new Map(dto.asignaciones.map((a) => [`${a.personaId}|${encuentroId(a.fecha, a.clave)}`, { userId: a.personaId, id: encuentroId(a.fecha, a.clave), fecha: a.fecha }]));

    const aviso = await this.guarded(() => this.db.transaction(async (client) => {
      // El equipo se bloquea primero: dos personas guardando a la vez no se pisan.
      await client.query('SELECT id FROM arm_app.volunteer_teams WHERE id = $1 FOR UPDATE', [equipoId]);
      const actual = (await client.query('SELECT id, status, version FROM arm_app.volunteer_calls WHERE team_id = $1 AND week_start = $2', [equipoId, semana])).rows[0];
      if ((actual ? Number(actual.version) : null) !== (dto.version ?? null)) throw new ConflictException('Otra persona cambió esta convocatoria. Vuelve a cargarla antes de guardar');
      const previas = actual ? (await client.query(
        'SELECT id, user_id, service_date::text AS fecha, slot_key, slot_label, status FROM arm_app.volunteer_assignments WHERE call_id = $1', [actual.id])).rows : [];
      const clave = (r: any) => `${r.user_id}|${encuentroId(r.fecha, r.slot_key)}`;
      const existentes = new Set(previas.map(clave));
      // Lo que ya pasó no se modifica.
      const quitar = previas.filter((r: any) => r.fecha >= hoy && !pedidas.has(clave(r)));
      const nuevas = [...pedidas].filter(([k]) => !existentes.has(k)).map(([, a]) => a);
      for (const a of nuevas) {
        if (!encuentros.has(a.id)) throw new BadRequestException('Un encuentro no corresponde a los horarios del campus. Vuelve a cargar la semana');
        if (a.fecha < hoy) throw new BadRequestException('No se puede convocar para un encuentro que ya pasó');
      }
      const gente = new Map<number, string>((await client.query(
        `SELECT u.id, ${NOMBRE} AS nombre FROM arm_app.volunteer_members m JOIN arm_app.users u ON u.id = m.user_id AND u.status = 'active' AND u."campusId" = $2 WHERE m.team_id = $1`,
        [equipoId, equipo.campusId])).rows.map((r: any) => [Number(r.id), String(r.nombre)]));
      if (nuevas.some((a) => !gente.has(a.userId))) throw new BadRequestException('Una de las personas ya no está en el equipo. Vuelve a cargar la semana');

      const no = new Set((await client.query(
        'SELECT user_id, service_date::text AS fecha, slot_key FROM arm_app.volunteer_availability WHERE campus_id = $1 AND service_date BETWEEN $2 AND $3 AND NOT available AND user_id = ANY($4::bigint[])',
        [equipo.campusId, semana, shiftDay(semana, 6), [...gente.keys()]])).rows.map(clave));
      const sigue = previas.filter((r: any) => r.status === 'pendiente' && r.fecha >= hoy && pedidas.has(clave(r))).map((r: any) => ({ userId: Number(r.user_id), id: encuentroId(r.fecha, r.slot_key) }));
      const choque = [...nuevas, ...sigue].find((a) => no.has(`${a.userId}|${a.id}`));
      if (choque) throw new ConflictException(`${gente.get(choque.userId) ?? 'Una persona'} informó que no puede el ${encuentros.get(choque.id)?.etiqueta ?? 'encuentro elegido'}`);

      const estabaPublicada = actual?.status === 'publicada', publicada = estabaPublicada || dto.publicar;
      if (publicada && !estabaPublicada && previas.length - quitar.length + nuevas.length === 0) throw new BadRequestException('Elige al menos a una persona antes de publicar');
      const llamado = (await client.query(
        `INSERT INTO arm_app.volunteer_calls AS c (team_id, week_start, status, message, published_at, updated_by) VALUES ($1, $2, $3, $4, CASE WHEN $3 = 'publicada' THEN now() END, $5)
         ON CONFLICT (team_id, week_start) DO UPDATE SET status = excluded.status, message = excluded.message, published_at = coalesce(c.published_at, excluded.published_at),
           updated_by = excluded.updated_by, version = c.version + 1, updated_at = now() RETURNING id`,
        [equipoId, semana, publicada ? 'publicada' : 'borrador', dto.mensaje.trim(), Number(user.sub)])).rows[0].id;
      if (quitar.length) await client.query('DELETE FROM arm_app.volunteer_assignments WHERE id = ANY($1::uuid[])', [quitar.map((r: any) => r.id)]);
      for (const a of nuevas) {
        const e = encuentros.get(a.id)!;
        await client.query('INSERT INTO arm_app.volunteer_assignments (call_id, user_id, service_date, slot_key, slot_label, slot_hours) VALUES ($1, $2, $3, $4, $5, $6)', [llamado, a.userId, e.fecha, e.clave, e.etiqueta, e.horas]);
      }
      if (!publicada) return null;
      const turnos = [...nuevas, ...(estabaPublicada ? [] : sigue)].map((a) => ({ userId: a.userId, texto: `${fechaLarga(a.id.split('|')[0])} (${encuentros.get(a.id)?.horas ?? ''})`, fecha: a.id }));
      return { turnos, bajas: estabaPublicada ? quitar.filter((r: any) => r.status !== 'rechazado').map((r: any) => ({ userId: Number(r.user_id), texto: fechaLarga(r.fecha), fecha: r.fecha })) : [] };
    }));

    const porPersona = (lista: { userId: number; texto: string; fecha: string }[]) => [...new Set(lista.map((t) => t.userId))]
      .map((id) => ({ id, texto: lista.filter((t) => t.userId === id).sort((a, b) => a.fecha.localeCompare(b.fecha)).map((t) => t.texto).join(', ') }));
    for (const p of porPersona(aviso?.turnos ?? [])) await this.avisar([p.id], `Te convocaron a servir en ${equipo.nombre}`, `${p.texto}. Confirma si puedes.`);
    for (const p of porPersona(aviso?.bajas ?? [])) await this.avisar([p.id], `Cambió tu convocatoria en ${equipo.nombre}`, `Ya no sirves: ${p.texto}.`);
    return this.semanaEquipo(user, equipoId, semana);
  }

  // ── Mi servicio ───────────────────────────────────────────────────────────

  /** Lo que ve cada voluntario: sus convocatorias y su disponibilidad de las próximas semanas. */
  async mio(user: VoluntariosUser) {
    const userId = Number(user.sub), hoy = this.hoy(), lunes = mondayOf(hoy);
    const [equipos, campuses] = await Promise.all([this.misEquipos(userId), this.activos()]);
    const campus = campuses.find((c) => c.id === equipos[0]?.campusId);
    const [convocatorias, respuestas] = await Promise.all([
      this.rows(
        `SELECT a.id, a.service_date::text AS fecha, a.slot_key, a.slot_label, a.slot_hours, a.status, a.reason, t.name AS equipo, c.message
           FROM arm_app.volunteer_assignments a JOIN arm_app.volunteer_calls c ON c.id = a.call_id AND c.status = 'publicada' JOIN arm_app.volunteer_teams t ON t.id = c.team_id AND t.is_active
          WHERE a.user_id = $1 AND a.service_date >= $2 ORDER BY a.service_date, a.slot_hours, t.name`, [userId, hoy]),
      campus ? this.rows('SELECT service_date::text AS fecha, slot_key, available FROM arm_app.volunteer_availability WHERE user_id = $1 AND campus_id = $2 AND service_date >= $3', [userId, campus.id, hoy]) : [],
    ]);
    const semanas = campus ? Array.from({ length: SEMANAS }, (_, i) => shiftDay(lunes, i * 7)) : [];
    return {
      hoy, campus: campus ? { id: campus.id, nombre: campus.name } : null, equipos: equipos.map(({ id, nombre, rol }) => ({ id, nombre, rol })),
      convocatorias: convocatorias.map((r) => ({
        id: String(r.id), encuentroId: encuentroId(r.fecha, r.slot_key), fecha: String(r.fecha), etiqueta: String(r.slot_label), horas: String(r.slot_hours),
        equipo: String(r.equipo), mensaje: String(r.message), estado: r.status as 'pendiente' | 'confirmado' | 'rechazado', motivo: (r.reason ?? null) as string | null,
      })),
      semanas: semanas.map((desde) => ({ desde, hasta: shiftDay(desde, 6), encuentros: encuentrosDe(campus!, desde).filter((e) => e.fecha >= hoy) })).filter((s) => s.encuentros.length),
      disponibilidad: Object.fromEntries(respuestas.map((r) => [encuentroId(r.fecha, r.slot_key), r.available as boolean])),
    };
  }

  async guardarDisponibilidad(user: VoluntariosUser, dto: DisponibilidadVoluntarioDto) {
    const userId = Number(user.sub), actual = await this.mio(user);
    if (!actual.campus) throw new ForbiddenException('Todavía no estás en un equipo de voluntarios');
    const validos = new Set(actual.semanas.flatMap((s) => s.encuentros.map((e) => e.id)));
    const respuestas = new Map(dto.respuestas.map((r) => [encuentroId(r.fecha, r.clave), r]));
    for (const [id, r] of respuestas) {
      if (!validos.has(id)) throw new BadRequestException('Ese encuentro ya no está disponible. Vuelve a cargar la página');
      if (!r.disponible && actual.convocatorias.some((c) => c.encuentroId === id && c.estado !== 'rechazado')) throw new ConflictException('Ya estás convocado para ese encuentro: responde la convocatoria');
    }
    await this.guarded(() => this.db.transaction(async (client) => {
      for (const r of respuestas.values()) await this.anotar(client, userId, actual.campus!.id, r.fecha, r.clave, r.disponible);
    }));
    return this.mio(user);
  }
  private anotar(client: SqlConnection, userId: number, campusId: number, fecha: string, clave: string, disponible: boolean) {
    return client.query(
      `INSERT INTO arm_app.volunteer_availability (user_id, campus_id, service_date, slot_key, available) VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (user_id, campus_id, service_date, slot_key) DO UPDATE SET available = excluded.available, updated_at = now()`, [userId, campusId, fecha, clave, disponible]);
  }

  /** Confirma o rechaza. La disponibilidad queda igual a la respuesta, así el líder no vuelve a convocar a quien no puede. */
  async responder(user: VoluntariosUser, dto: ResponderConvocatoriaDto) {
    const userId = Number(user.sub), ids = [...new Set(dto.ids)], motivo = dto.confirma ? null : dto.motivo?.trim() || null;
    const cambios = await this.guarded(() => this.db.transaction(async (client) => {
      const rows = (await client.query(
        `UPDATE arm_app.volunteer_assignments a SET status = $3, reason = $4, responded_at = now()
           FROM arm_app.volunteer_calls c JOIN arm_app.volunteer_teams t ON t.id = c.team_id AND t.is_active
          WHERE a.id = ANY($1::uuid[]) AND a.user_id = $2 AND c.id = a.call_id AND c.status = 'publicada' AND a.service_date >= $5
        RETURNING a.service_date::text AS fecha, a.slot_key, t.id AS team_id, t.name AS equipo, t.campus_id`,
        [ids, userId, dto.confirma ? 'confirmado' : 'rechazado', motivo, this.hoy()])).rows;
      if (rows.length !== ids.length) throw new NotFoundException('Esta convocatoria cambió. Vuelve a cargar la página');
      for (const r of rows) await this.anotar(client, userId, Number(r.campus_id), r.fecha, r.slot_key, dto.confirma);
      return rows;
    }));
    if (!dto.confirma) {
      const nombre = (await this.rows(`SELECT ${NOMBRE} AS nombre FROM arm_app.users u WHERE u.id = $1`, [userId]))[0]?.nombre ?? 'Un voluntario';
      for (const teamId of new Set(cambios.map((r: any) => r.team_id))) {
        const suyos = cambios.filter((r: any) => r.team_id === teamId);
        const lideres = (await this.rows(`SELECT m.user_id FROM arm_app.volunteer_members m JOIN arm_app.users u ON u.id = m.user_id AND u."campusId" = $2 WHERE m.team_id = $1 AND m.role = 'lider' AND m.user_id <> $3`, [teamId, suyos[0].campus_id, userId])).map((r) => Number(r.user_id));
        await this.avisar(lideres, `${nombre} no puede servir en ${suyos[0].equipo}`, `${suyos.map((r: any) => fechaLarga(r.fecha)).join(', ')}${motivo ? `. ${motivo}` : ''}`);
      }
    }
    return this.mio(user);
  }
}
