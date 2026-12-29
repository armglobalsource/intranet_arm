import { describe, expect, it } from 'vitest';
import { mobileTabs } from './mobile-tabs';
import { onlyReports, REGISTER_HREF, reporterLinks } from './reporter-mode';
import { CONEXION_HREF } from './statistics-navigation';

const cuenta = ['content:view', 'orgchart:view', 'directory:view'];

describe('voluntario que solo reporta', () => {
  it('lo reconoce por registrar encuentros o ingresar Conexión sobre una cuenta común', () => {
    expect(onlyReports([...cuenta, 'encuentros:create', 'encuentros:view'])).toBe(true);
    expect(onlyReports([...cuenta, 'conexion:report'])).toBe(true);
  });
  it('sin función de reporte, o con cualquier otra, conserva el menú completo', () => {
    expect(onlyReports(cuenta)).toBe(false);
    expect(onlyReports([])).toBe(false);
    expect(onlyReports(['*'])).toBe(false);
    for (const otro of ['encuentros:review', 'conexion:review', 'estadisticas:view', 'fichas:view', 'eventos:checkin', 'encuentros:*']) {
      expect(onlyReports([...cuenta, 'encuentros:create', otro])).toBe(false);
    }
  });
  it('ve solo sus formularios, y su servicio si está en un equipo', () => {
    expect(reporterLinks(['encuentros:create']).map((l) => l.href)).toEqual([REGISTER_HREF]);
    expect(reporterLinks(['conexion:report']).map((l) => l.href)).toEqual([CONEXION_HREF]);
    expect(reporterLinks(['encuentros:create', 'conexion:report'], true).map((l) => l.id)).toEqual(['report', 'connection', 'volunteers']);
  });
  it('la barra del teléfono no le muestra Inicio ni Estadísticas', () => {
    expect(mobileTabs(reporterLinks(['encuentros:create'])).map((t) => t.label)).toEqual(['Reportar']);
    expect(mobileTabs(reporterLinks(['encuentros:create', 'conexion:report'], true)).map((t) => t.label)).toEqual(['Reportar', 'Conexión', 'Voluntarios']);
  });
});
