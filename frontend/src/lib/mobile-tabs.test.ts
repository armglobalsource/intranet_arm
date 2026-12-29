import { describe, expect, it } from 'vitest';
import { mobileTabs } from './mobile-tabs';
import { STATS_ROOT, statsSections } from './statistics-navigation';

const ids = (groups: Parameters<typeof mobileTabs>[0]) => mobileTabs(groups).map((t) => t.id);

describe('barra inferior del teléfono', () => {
  it('muestra solo Inicio a quien no tiene módulos', () => {
    expect(ids([{ href: '/dashboard' }, { href: '/dashboard/correos' }])).toEqual(['home']);
  });
  it('con solo el registro disponible no lo repite como Estadísticas', () => {
    expect(ids([{ href: '/dashboard' }, { href: STATS_ROOT, children: [{ href: `${STATS_ROOT}/registrar` }] }])).toEqual(['home', 'report']);
  });
  it('al líder, Estadísticas lo lleva a su control de reportes', () => {
    const tabs = mobileTabs([{ href: STATS_ROOT, children: [{ href: `${STATS_ROOT}/operacion` }, { href: `${STATS_ROOT}/registrar` }] }]);
    expect(tabs.at(-1)).toMatchObject({ id: 'stats', href: `${STATS_ROOT}/operacion` });
  });
  it('prioriza los accesos de uso diario y no pasa de cuatro', () => {
    const tabs = mobileTabs([
      { href: '/dashboard' }, { href: '/dashboard/mailing' },
      { href: '/dashboard/eventos', children: [{ href: '/dashboard/eventos/acceso' }] },
      { href: '/dashboard/produccion-general', children: [{ href: '/dashboard/fichas-tecnicas' }] },
      { href: STATS_ROOT, children: [{ href: STATS_ROOT }, { href: `${STATS_ROOT}/registrar` }] },
    ]);
    expect(tabs.map((t) => t.id)).toEqual(['home', 'report', 'stats', 'fichas']);
  });
  it('Voluntarios queda a mano de quien no tiene otros módulos', () => {
    expect(ids([{ href: '/dashboard' }, { href: '/dashboard/voluntarios' }])).toEqual(['home', 'volunteers']);
  });
  it('en Eventos abre la pantalla que la persona sí puede ver', () => {
    const tabs = mobileTabs([{ href: '/dashboard/eventos', children: [{ href: '/dashboard/eventos/acceso' }] }]);
    expect(tabs.at(-1)).toMatchObject({ id: 'events', href: '/dashboard/eventos/acceso' });
  });
});

describe('secciones de Estadísticas en el teléfono', () => {
  const labels = (...granted: string[]) => statsSections((p) => granted.includes(p)).map((s) => s.label);
  it('el líder ve su registro y el control, no los indicadores', () => {
    expect(labels('encuentros:create')).toEqual(['Registrar', 'Control de reportes']);
  });
  it('Reporte semanal y Equipo dependen de sus permisos', () => {
    expect(labels('estadisticas:view')).not.toContain('Reporte semanal');
    expect(labels('estadisticas:view')).not.toContain('Equipo');
    expect(labels('estadisticas:view', 'estadisticas:viewAll', 'estadisticas:manage')).toEqual(expect.arrayContaining(['Reporte semanal', 'Equipo']));
  });
});
