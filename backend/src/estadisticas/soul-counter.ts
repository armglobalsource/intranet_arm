import { Controller, Get, Header, Injectable } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../common/decorators/public.decorator';
import { PostgresEstadisticasService } from './postgres-estadisticas.service';

/**
 * Contador de almas para las TV de los campus: cuántas personas han recibido a Jesús desde 2020
 * (decisiones presenciales + online de los reportes aprobados), en total y por campus.
 * Es el mismo cálculo de Estadísticas (histórico, todos los campus), así ambas cifras coinciden.
 * Público y sin datos personales: solo totales.
 */
export interface SoulCount {
  total: number;
  desde: string;
  campus: { id: number; nombre: string; slug: string; total: number }[];
  actualizado: string;
}

/** «Campus Puerto Natales» → «puerto-natales», «Concepción» → «concepcion». */
export function campusSlug(name: string) {
  return String(name ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/^campus\s+/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

/** Varias TV consultan cada pocos segundos: se recalcula como mucho cada 20 segundos. */
export const SOUL_CACHE_MS = 20_000;

@Injectable()
export class SoulCounterService {
  private cache: { at: number; value: SoulCount } | null = null;
  private pending: Promise<SoulCount> | null = null;
  constructor(private readonly stats: PostgresEstadisticasService) {}

  async count(now = Date.now()): Promise<SoulCount> {
    if (this.cache && now - this.cache.at < SOUL_CACHE_MS) return this.cache.value;
    if (!this.pending) {
      this.pending = this.compute()
        .then((value) => { this.cache = { at: Date.now(), value }; return value; })
        .finally(() => { this.pending = null; });
    }
    try {
      return await this.pending;
    } catch (err) {
      // Si la base falla un momento, la TV sigue mostrando la última cifra conocida.
      if (this.cache) return this.cache.value;
      throw err;
    }
  }

  private async compute(): Promise<SoulCount> {
    const year = Number(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Santiago', year: 'numeric' }).format(new Date()));
    const data: any = await this.stats.dashboard({ year, groupBy: 'year', type: 'all', canViewAll: true, history: true });
    const campus = (data.byCampus ?? [])
      .filter((c: any) => c.isActive || (c.metrics?.manitosTotal ?? 0) > 0)
      .map((c: any) => ({ id: Number(c.campusId), nombre: String(c.campusName), slug: campusSlug(c.campusName), total: Number(c.metrics?.manitosTotal ?? 0) }))
      .sort((a: SoulCount['campus'][number], b: SoulCount['campus'][number]) => b.total - a.total || a.nombre.localeCompare(b.nombre, 'es'));
    return { total: Number(data.totals?.manitosTotal ?? 0), desde: String(data.meta?.from ?? '2020-01-01'), campus, actualizado: new Date().toISOString() };
  }
}

@Controller('public/contador-almas')
export class SoulCounterController {
  constructor(private readonly counter: SoulCounterService) {}

  @Public()
  @Get()
  @Throttle({ default: { limit: 60, ttl: 60000 } })
  @Header('Cache-Control', 'public, max-age=10, s-maxage=15')
  count() {
    return this.counter.count();
  }
}
