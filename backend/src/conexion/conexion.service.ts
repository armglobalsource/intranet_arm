import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException, Optional, ServiceUnavailableException } from '@nestjs/common';
import { ArmRecordStore } from '../common/database/arm-record-store';
import { DatabaseService } from '../common/database/database.service';
import { PostgresCampusService } from '../campus/postgres-campus.service';
import { nowInSantiago } from '../encuentros/encuentros.pending';
import { estadoDe } from '../encuentros/encuentros.review';
import type { RecordUser } from '../encuentros/encuentros.scope';
import { shiftDay, validDay } from '../estadisticas/statistics-range';
import { mondayOf } from '../estadisticas/weekly-report';
import { PostgresNotificationsService } from '../notifications/postgres-notifications.service';
import {
  canApprove, canSeeNames, canSeeTotals, editDenied, encuentrosDeSemana, mismoEncuentro, normalizar, problema, sinNombres, sinTotales, sumar, totales,
  type CampusConexion, type EstadoConexion, type EncuentroConexion, type TotalesConexion,
} from './conexion.report';
import type { GuardarConexionDto } from './dto/conexion.dto';

const LINK = '/dashboard/produccion-general/estadisticas/conexion';
/** La tabla aún no existe (migración pendiente). */
const missingTable = (err: unknown) => (err as { code?: string })?.code === '42P01';
const PENDIENTE = 'El reporte de Conexión aún no está habilitado. Falta aplicar la migración.';
const COLUMNS = `r.id, r.campus_id, r.week_start::text AS semana, r.status, r.leaders, r.encounters, r.step_one, r.step_two,
  r.observation, r.version, r.submitted_by, r.updated_at`;

interface Reporte {
  id: string; campusId: number; semana: string; estado: EstadoConexion; lideres: string; encuentros: EncuentroConexion[];
  paso1: number | null; paso2: number | null; observacion: string | null; version: number; enviadoPor: number | null; actualizado: string;
}
const toReporte = (r: any): Reporte => ({
  id: String(r.id), campusId: Number(r.campus_id), semana: r.semana, estado: r.status, lideres: r.leaders, encuentros: r.encounters ?? [],
  paso1: r.step_one, paso2: r.step_two, observacion: r.observation ?? null, version: Number(r.version),
  enviadoPor: r.submitted_by == null ? null : Number(r.submitted_by), actualizado: new Date(r.updated_at).toISOString(),
});

@Injectable()
export class ConexionService {
  private readonly logger = new Logger(ConexionService.name);
  constructor(
    private db: DatabaseService,
    private campuses: PostgresCampusService,
    private records: ArmRecordStore,
    @Optional() private notifications?: PostgresNotificationsService,
  ) {}

  private async query(sql: string, values: unknown[]) {
    try { return await this.db.query<any>(sql, values); }
    catch (err) { if (missingTable(err)) throw new ServiceUnavailableException(PENDIENTE); throw err; }
  }
  /** Los avisos nunca impiden guardar el reporte. */
  private async notify(task: () => Promise<unknown> | undefined) {
    try { await task(); } catch (error) { this.logger.warn(`No se pudo enviar la notificación: ${(error as Error).message}`); }
  }
  private lunes(semana?: string) {
    if (!semana || !validDay(semana)) throw new BadRequestException('Elige una semana válida');
    return mondayOf(semana);
  }
  private async visibles(user: RecordUser): Promise<CampusConexion[]> {
    return ((await this.campuses.findAll()) as any[]).filter((c) => c.isActive !== false && canSeeTotals(user, c)).map((c) => ({ ...c, id: Number(c.id) }));
  }
  private async find(campusId: number, semana: string) {
    const row = (await this.query(`SELECT ${COLUMNS} FROM arm_app.conexion_reports r WHERE r.campus_id=$1 AND r.week_start=$2`, [campusId, semana])).rows[0];
    return row ? toReporte(row) : null;
  }

  /** Todo lo que necesita la pantalla: el reporte de la semana, sus encuentros y lo que dijo el reporte general. */
  async semana(user: RecordUser, campusIdText: string | undefined, semanaText: string | undefined) {
    const semana = this.lunes(semanaText);
    const campuses = await this.visibles(user);
    if (!campuses.length) throw new ForbiddenException('No tienes acceso a los reportes de Conexión');
    const campusId = campusIdText ? Number(campusIdText) : (campuses.find((c) => String(c.id) === String(user.campusId)) ?? campuses[0]).id;
    const campus = campuses.find((c) => c.id === campusId);
    if (!campus) throw new ForbiddenException('No tienes acceso a los reportes de Conexión de este campus');

    const hasta = shiftDay(semana, 6);
    const [reporte, anterior, generales] = await Promise.all([
      this.find(campusId, semana),
      this.query('SELECT leaders FROM arm_app.conexion_reports WHERE campus_id=$1 AND week_start<$2 AND leaders<>\'\' ORDER BY week_start DESC LIMIT 1', [campusId, semana]),
      this.records.list('encuentros', { campus: campus.name, start: semana, end: `${hasta}T23:59:59.999Z` }) as Promise<any[]>,
    ]);
    const nombres = canSeeNames(user, campus);
    // Un borrador es trabajo en curso: quien solo ve cifras lo encuentra vacío.
    const visible = reporte && (nombres || reporte.estado === 'subido') ? reporte : null;
    const agenda = encuentrosDeSemana(campus, semana);
    const todos = [...agenda, ...(visible?.encuentros ?? []).filter((e) => !agenda.some((a) => mismoEncuentro(a, e)))];
    return {
      campus: { id: campus.id, nombre: campus.name }, campuses: campuses.map((c) => ({ id: c.id, nombre: c.name })),
      semana: { desde: semana, hasta }, hoy: nowInSantiago().date,
      reporte: visible && { ...visible, encuentros: nombres ? visible.encuentros : sinNombres(visible.encuentros), totales: totales(visible) },
      encuentros: agenda, lideresAnteriores: nombres ? anterior.rows[0]?.leaders ?? null : null,
      // El mismo dato por otra vía: se compara, nunca se suma.
      general: todos.map((e) => {
        const r = generales.find((g) => g.tipo !== 'evento' && g.fechaPrecision !== 'mes' && mismoEncuentro(e, g));
        return { fecha: e.fecha, encuentro: e.encuentro, nuevos: typeof r?.nuevos === 'number' ? r.nuevos : null, estado: r ? estadoDe(r) : null };
      }),
      puede: { editar: !editDenied(user, campus, reporte?.estado ?? null), revisar: canApprove(user, campus), nombres },
    };
  }

  /** Últimos reportes de los campus que puede ver, sin datos personales. */
  async recientes(user: RecordUser) {
    const campuses = await this.visibles(user);
    if (!campuses.length) throw new ForbiddenException('No tienes acceso a los reportes de Conexión');
    const rows = (await this.query(
      `SELECT ${COLUMNS} FROM arm_app.conexion_reports r WHERE r.campus_id=ANY($1::bigint[]) AND r.week_start>=$2 ORDER BY r.week_start DESC, r.updated_at DESC LIMIT 200`,
      [campuses.map((c) => c.id), shiftDay(mondayOf(nowInSantiago().date), -7 * 12)],
    )).rows.map(toReporte);
    return rows.flatMap((r) => {
      const campus = campuses.find((c) => c.id === r.campusId)!;
      if (r.estado !== 'subido' && !canSeeNames(user, campus)) return [];
      const t = totales(r);
      return [{ id: r.id, campusId: r.campusId, campus: campus.name, semana: r.semana, hasta: shiftDay(r.semana, 6), estado: r.estado, nuevos: t.nuevos, paso1: t.paso1, paso2: t.paso2, porRevisar: r.estado === 'enviado' && canApprove(user, campus) }];
    });
  }

  /**
   * Cifras del período para Estadísticas: solo reportes subidos. Cada persona cuenta por la fecha de su
   * encuentro; Paso 1 y Paso 2 son semanales y cuentan en el período que contiene el lunes de esa semana.
   */
  async resumen(user: RecordUser, desde: string | undefined, hasta: string | undefined, campusIdText?: string) {
    if (!desde || !hasta || !validDay(desde) || !validDay(hasta) || desde > hasta) throw new BadRequestException('Rango inválido');
    const campuses = (await this.visibles(user)).filter((c) => !campusIdText || String(c.id) === campusIdText);
    const empty = { habilitado: true, totales: sinTotales(), campus: [] as { campusId: number; reportes: number; totales: TotalesConexion }[] };
    if (!campuses.length) return empty;
    let rows: Reporte[];
    try {
      rows = (await this.db.query<any>(
        `SELECT ${COLUMNS} FROM arm_app.conexion_reports r WHERE r.campus_id=ANY($1::bigint[]) AND r.status='subido' AND r.week_start BETWEEN $2::date - 6 AND $3::date`,
        [campuses.map((c) => c.id), desde, hasta],
      )).rows.map(toReporte);
    } catch (err) {
      // Sin la tabla, Estadísticas sigue funcionando igual que antes.
      if (missingTable(err)) return { ...empty, habilitado: false };
      throw err;
    }
    for (const r of rows) {
      let c = empty.campus.find((x) => x.campusId === r.campusId);
      if (!c) empty.campus.push(c = { campusId: r.campusId, reportes: 0, totales: sinTotales() });
      const personas = r.encuentros.filter((e) => e.fecha >= desde && e.fecha <= hasta).flatMap((e) => e.nuevos);
      const pasos = r.semana >= desde && r.semana <= hasta;
      c.reportes += 1;
      for (const t of [c.totales, empty.totales]) sumar(t, personas, pasos ? r.paso1 ?? 0 : 0, pasos ? r.paso2 ?? 0 : 0);
    }
    return empty;
  }

  async guardar(user: RecordUser, dto: GuardarConexionDto) {
    const semana = this.lunes(dto.semana);
    const campus = await this.campuses.findOne(dto.campusId) as any as CampusConexion;
    const actual = await this.find(dto.campusId, semana);
    const denied = editDenied(user, campus, actual?.estado ?? null);
    if (denied) throw new ForbiddenException(denied);
    if ((actual?.version ?? null) !== (dto.version ?? null)) throw new ConflictException('Otra persona guardó cambios en este reporte. Recarga para verlos antes de continuar');

    const data = { lideres: dto.lideres.trim(), encuentros: normalizar(dto.encuentros), paso1: dto.paso1 ?? null, paso2: dto.paso2 ?? null };
    // Lo que ya está por revisar o subido no puede volver a quedar incompleto.
    const completo = dto.enviar || actual?.estado === 'enviado' || actual?.estado === 'subido';
    const error = problema(campus, semana, nowInSantiago().date, data, completo);
    if (error) throw new BadRequestException(error);
    const estado: EstadoConexion = actual?.estado === 'subido' ? 'subido' : dto.enviar ? 'enviado' : actual?.estado ?? 'borrador';
    const nuevoEnvio = estado === 'enviado' && actual?.estado !== 'enviado';

    const values = [dto.campusId, semana, estado, data.lideres, JSON.stringify(data.encuentros), data.paso1, data.paso2, Number(user.sub), nuevoEnvio];
    const result = actual
      ? await this.query(
        `UPDATE arm_app.conexion_reports SET status=$3, leaders=$4, encounters=$5::jsonb, step_one=$6, step_two=$7, updated_by=$8, updated_at=now(), version=version+1,
           submitted_by=CASE WHEN $9::boolean THEN $8 ELSE submitted_by END, observation=CASE WHEN $9::boolean THEN NULL ELSE observation END
         WHERE campus_id=$1 AND week_start=$2 AND version=$10 RETURNING id`, [...values, actual.version])
      : await this.query(
        `INSERT INTO arm_app.conexion_reports(campus_id, week_start, status, leaders, encounters, step_one, step_two, created_by, updated_by, submitted_by)
         VALUES ($1,$2,$3,$4,$5::jsonb,$6,$7,$8,$8,CASE WHEN $9::boolean THEN $8::bigint END) ON CONFLICT (campus_id, week_start) DO NOTHING RETURNING id`, values);
    if (!result.rows[0]) throw new ConflictException('Otra persona guardó cambios en este reporte. Recarga para verlos antes de continuar');

    if (nuevoEnvio) {
      await this.notify(() => this.notifications?.createForCampusPermission(dto.campusId, ['encuentros:review', 'conexion:review'], (campus.adminIds as number[]) ?? [], {
        title: 'Reporte de Conexión por revisar',
        body: `La semana del ${semana} al ${shiftDay(semana, 6)} (${campus.name}) espera tu revisión.`,
        link: `${LINK}?semana=${semana}&campus=${campus.id}`,
      }));
    }
    return this.semana(user, String(dto.campusId), semana);
  }

  // ── Revisión del administrador del campus ────────────────────────────────

  async revisar(user: RecordUser, id: string, version: number, observacion: string | null) {
    if (!/^[0-9a-f-]{36}$/i.test(id)) throw new NotFoundException('Reporte no encontrado');
    const row = (await this.query(`SELECT ${COLUMNS} FROM arm_app.conexion_reports r WHERE r.id=$1`, [id])).rows[0];
    if (!row) throw new NotFoundException('Reporte no encontrado');
    const actual = toReporte(row);
    const campus = await this.campuses.findOne(actual.campusId) as any as CampusConexion;
    if (!canApprove(user, campus)) throw new ForbiddenException('Solo quien aprueba los reportes de Conexión del campus puede revisar este reporte');
    const texto = observacion?.trim() ?? null;
    if (observacion != null && !texto) throw new BadRequestException('Escribe qué hay que corregir');
    // Se sube lo que está por revisar; también se puede devolver algo ya subido por error.
    if (actual.estado !== 'enviado' && !(texto && actual.estado === 'subido')) throw new ConflictException('Este reporte no está por revisar');
    const done = await this.query(
      `UPDATE arm_app.conexion_reports SET status=$3, observation=$4, reviewed_by=$5, reviewed_at=now(), updated_at=now(), version=version+1
        WHERE id=$1 AND version=$2 RETURNING id`, [id, version, texto ? 'observado' : 'subido', texto, Number(user.sub)]);
    if (!done.rows[0]) throw new ConflictException('El reporte cambió mientras lo revisabas. Recarga antes de continuar');
    if (texto && actual.enviadoPor && String(actual.enviadoPor) !== String(user.sub)) {
      await this.notify(() => this.notifications?.create({
        userId: actual.enviadoPor!, title: 'Tu reporte de Conexión tiene observaciones',
        body: `Semana del ${actual.semana} (${campus.name}): ${texto}`, link: `${LINK}?semana=${actual.semana}&campus=${campus.id}`,
      }, Number(user.sub)));
    }
    return this.semana(user, String(actual.campusId), actual.semana);
  }
}
