import { BadRequestException, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { DatabaseService } from '../common/database/database.service';
import { validDay } from './statistics-range';
import { mondayOf } from './weekly-report';

/**
 * Notas de contexto: explican una semana con volumen inusual (p. ej. Navidad) para que nadie
 * lea el salto como un error. Se muestran en rojo en los gráficos, el control y el reporte semanal.
 * Sin campus, la nota aplica a todos los campus.
 */
export interface StatisticsNote {
  id: string; campusId: number | null; campus: string | null; semana: string; hasta: string;
  texto: string; inusual: boolean; autor: string | null; actualizado: string;
}

/** La tabla aún no existe (migración pendiente): se lee como vacía y no rompe los indicadores. */
const missingTable = (err: unknown) => (err as { code?: string })?.code === '42P01';
const addDays = (key: string, days: number) => { const d = new Date(`${key}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0, 10); };

@Injectable()
export class StatisticsNotesService {
  constructor(private db: DatabaseService) {}

  /** Notas de las semanas que tocan el rango. campusIds null = todos; siempre incluye las notas generales. */
  async list(from: string, to: string, campusIds: number[] | null): Promise<StatisticsNote[]> {
    if (!validDay(from) || !validDay(to)) throw new BadRequestException('Rango inválido');
    try {
      const rows = (await this.db.query(
        `SELECT n.id, n.campus_id, c.name AS campus, n.week_start::text AS semana, n.text, n.unusual, n.updated_at,
                trim(coalesce(u."firstName",'') || ' ' || coalesce(u."lastName",'')) AS autor
           FROM arm_app.statistics_notes n
           LEFT JOIN arm_app.campuses c ON c.id = n.campus_id
           LEFT JOIN arm_app.users u ON u.id = coalesce(n.updated_by, n.created_by)
          WHERE n.week_start BETWEEN $1::date - 6 AND $2::date
            AND (n.campus_id IS NULL OR $3::bigint[] IS NULL OR n.campus_id = ANY($3::bigint[]))
          ORDER BY n.week_start, c.name NULLS FIRST`,
        [from, to, campusIds],
      )).rows;
      return rows.map((r: any) => ({
        id: String(r.id), campusId: r.campus_id == null ? null : Number(r.campus_id), campus: r.campus ?? null,
        semana: r.semana, hasta: addDays(r.semana, 6), texto: r.text, inusual: !!r.unusual,
        autor: r.autor || null, actualizado: new Date(r.updated_at).toISOString(),
      }));
    } catch (err) {
      if (missingTable(err)) return [];
      throw err;
    }
  }

  /** Crea o reemplaza la nota de esa semana y campus (una por semana y campus). */
  async save(input: { campusId?: number | null; semana: string; texto: string; inusual?: boolean }, userId: number) {
    if (!validDay(input.semana)) throw new BadRequestException('Elige una semana válida');
    const texto = input.texto.trim();
    if (!texto) throw new BadRequestException('Escribe la nota');
    const semana = mondayOf(input.semana);
    const campusId = input.campusId ?? null;
    try {
      const row = (await this.db.query(
        `INSERT INTO arm_app.statistics_notes(campus_id, week_start, text, unusual, created_by, updated_by)
         VALUES ($1, $2, $3, $4, $5, $5)
         ON CONFLICT ((coalesce(campus_id, 0)), week_start)
         DO UPDATE SET text = excluded.text, unusual = excluded.unusual, updated_by = excluded.updated_by, updated_at = now()
         RETURNING id`,
        [campusId, semana, texto, input.inusual !== false, userId],
      )).rows[0];
      return (await this.list(semana, semana, campusId == null ? null : [campusId])).find((n) => n.id === String(row.id));
    } catch (err) {
      if (missingTable(err)) throw new ServiceUnavailableException('Las notas de contexto aún no están habilitadas. Falta aplicar la migración.');
      if ((err as { code?: string })?.code === '23503') throw new BadRequestException('El campus no existe');
      throw err;
    }
  }

  async remove(id: string) {
    if (!/^[0-9a-f-]{36}$/i.test(id)) throw new NotFoundException('Nota no encontrada');
    try {
      const result = await this.db.query('DELETE FROM arm_app.statistics_notes WHERE id = $1', [id]);
      if (!result.rowCount) throw new NotFoundException('Nota no encontrada');
      return { id };
    } catch (err) {
      if (missingTable(err)) throw new NotFoundException('Nota no encontrada');
      throw err;
    }
  }
}
