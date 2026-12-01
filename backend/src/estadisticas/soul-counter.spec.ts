import { describe, expect, it, vi } from 'vitest';
import { campusSlug, SOUL_CACHE_MS, SoulCounterService } from './soul-counter';

const dashboard = (total: number) => ({
  meta: { from: '2020-01-01' },
  totals: { manitosTotal: total },
  byCampus: [
    { campusId: 2, campusName: 'Puente Alto', isActive: true, metrics: { manitosTotal: 1733 } },
    { campusId: 1, campusName: 'Santiago', isActive: true, metrics: { manitosTotal: total - 1733 } },
    { campusId: 9, campusName: 'Campus Cerrado', isActive: false, metrics: { manitosTotal: 0 } },
    { campusId: 23, campusName: 'Campus Puerto Natales', isActive: true, metrics: { manitosTotal: 0 } },
  ],
});

describe('contador de almas', () => {
  it('usa el histórico de Estadísticas de todos los campus y ordena por total', async () => {
    const stats = { dashboard: vi.fn().mockResolvedValue(dashboard(16398)) };
    const out = await new SoulCounterService(stats as any).count();
    expect(stats.dashboard).toHaveBeenCalledWith(expect.objectContaining({ history: true, canViewAll: true, type: 'all' }));
    expect(out.total).toBe(16398);
    expect(out.desde).toBe('2020-01-01');
    // Los inactivos sin decisiones no aparecen.
    expect(out.campus.map((c) => [c.slug, c.total])).toEqual([['santiago', 14665], ['puente-alto', 1733], ['puerto-natales', 0]]);
  });

  it('calcula como mucho una vez cada 20 segundos y sigue mostrando la última cifra si la base falla', async () => {
    const stats = { dashboard: vi.fn().mockResolvedValueOnce(dashboard(100)).mockResolvedValueOnce(dashboard(112)).mockRejectedValueOnce(new Error('db')) };
    const counter = new SoulCounterService(stats as any);
    const t0 = Date.now();
    expect((await counter.count(t0)).total).toBe(100);
    expect((await counter.count(t0 + 1000)).total).toBe(100);
    expect(stats.dashboard).toHaveBeenCalledTimes(1);
    expect((await counter.count(t0 + SOUL_CACHE_MS + 60_000)).total).toBe(112);
    expect((await counter.count(t0 + 10 * SOUL_CACHE_MS + 60_000)).total).toBe(112);
  });

  it('arma direcciones simples para cada TV', () => {
    expect(campusSlug('Concepción')).toBe('concepcion');
    expect(campusSlug('Campus Puerto Natales')).toBe('puerto-natales');
    expect(campusSlug('La Plata')).toBe('la-plata');
  });
});
