import { describe, expect, it } from 'vitest';
import { contar, lunesDe, nombreCorto, nombreSemana, rangoSemana, semanaInicial, unirEncuentros, type EncuentroConexion } from './conexion-report';

const AM = 'Encuentro Domingo 11:00 hrs', PM = 'Encuentro Domingo 19:00 hrs';
const guardado: EncuentroConexion = { fecha: '2026-12-27', encuentro: AM, sinNuevos: false, nuevos: [{ grupo: 'mujer', via: 'redes_sociales' }, { grupo: 'nino', via: 'redes_sociales' }, { grupo: 'mujer', via: 'grupo_pequeno' }] };

describe('reporte de Conexión en pantalla', () => {
  it('conserva lo guardado, muestra lo que falta y mantiene los encuentros agregados', () => {
    const extra = { fecha: '2026-12-25', encuentro: 'Navidad', sinNuevos: true, nuevos: [] };
    const r = unirEncuentros([{ fecha: '2026-12-27', encuentro: AM }, { fecha: '2026-12-27', encuentro: PM }], [guardado, extra]);
    expect(r.map((e) => [e.encuentro, e.nuevos.length, e.sinNuevos])).toEqual([['Navidad', 0, true], [AM, 3, false], [PM, 0, false]]);
  });

  it('cuenta por grupo y ordena cómo llegaron', () => {
    const c = contar([guardado]);
    expect(c.nuevos).toBe(3);
    expect(c.grupos.map((g) => g.total)).toEqual([0, 2, 0, 1]);
    expect(c.vias.map((v) => [v.label, v.total])).toEqual([['Redes sociales', 2], ['Grupo pequeño', 1]]);
  });

  it('abre la semana que corresponde completar', () => {
    expect(lunesDe('2026-12-27')).toBe('2026-12-21');
    expect(semanaInicial('2026-12-28')).toBe('2026-12-21');
    expect(semanaInicial('2026-12-31')).toBe('2026-12-28');
    expect(nombreSemana('2026-12-21', '2026-12-28')).toBe('Semana pasada');
    expect(rangoSemana('2026-12-21')).toMatch(/^21 al 27.*2026$/);
    expect(nombreCorto(AM)).toBe('Domingo 11:00');
  });
});
