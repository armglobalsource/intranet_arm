import { describe, expect, it, vi } from 'vitest';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { canEditReport } from '../encuentros/encuentros.review';
import { correctionDiff, withCorrection, MAX_CORRECCIONES } from '../encuentros/encuentros.corrections';
import { buildWeeklyReport } from './weekly-report';
import { renderWeeklyReportHtml, renderWeeklyReportText } from './weekly-report.html';
import { StatisticsNotesService } from './statistics-notes.service';
import { StatisticsTeamService } from './statistics-team.service';
import { hasPermission, PERMISSION_CATALOG } from '../common/permissions';

const stats = { sub: 75, email: 'ruben@x', campusId: 1, permissions: ['estadisticas:view', 'estadisticas:viewAll', 'estadisticas:manage', 'encuentros:view', 'encuentros:create'] };
const leader = { sub: 7, email: 'lider@x', campusId: 1, permissions: ['encuentros:create'] };
const uploaded = { id: 'r1', estado: 'subido', campusId: 2, registradoPor: { uid: 3 } };

describe('equipo de Estadísticas: corrige reportes ya subidos', () => {
  it('existe el permiso y permite corregir lo subido de cualquier campus; un líder no', () => {
    expect((PERMISSION_CATALOG as any).estadisticas.actions.manage).toMatch(/corregir reportes/);
    expect(canEditReport(stats, uploaded, false)).toBeNull();
    expect(canEditReport(leader, uploaded, false)).toMatch(/ya fue subido/);
    expect(hasPermission(stats.permissions, 'encuentros:review')).toBe(false);
  });

  it('registra solo lo que cambió (de 15 a 20) con autor y fecha', () => {
    const current = { asistencia: { auditorio: 15, kids: 4 }, presencial: { acepto: 2 }, nuevos: null, predicador: 'Ana' };
    const next = { asistencia: { auditorio: 20, kids: 4 }, presencial: { acepto: 2 }, nuevos: 3, predicador: 'Ana ' };
    expect(correctionDiff(current, next)).toEqual([
      { campo: 'asistencia.auditorio', antes: 15, despues: 20 },
      { campo: 'nuevos', antes: null, despues: 3 },
    ]);
    const history = withCorrection(current, next, { uid: 75, email: 'ruben@x' }, '2026-12-01T12:00:00.000Z')!;
    expect(history).toHaveLength(1);
    expect(history[0]).toMatchObject({ por: { uid: 75 }, fecha: '2026-12-01T12:00:00.000Z' });
    expect(withCorrection(current, { asistencia: { auditorio: 15, kids: 4 } }, { uid: 1, email: 'a' })).toBeNull();
  });

  it('conserva solo las últimas correcciones', () => {
    const many = Array.from({ length: MAX_CORRECCIONES }, (_, i) => ({ por: { uid: 1, email: 'a' }, fecha: String(i), cambios: [] }));
    const out = withCorrection({ correcciones: many, nuevos: 1 }, { nuevos: 2 }, { uid: 2, email: 'b' })!;
    expect(out).toHaveLength(MAX_CORRECCIONES);
    expect(out.at(-1)!.cambios).toEqual([{ campo: 'nuevos', antes: 1, despues: 2 }]);
  });
});

describe('reporte semanal: personas nuevas y notas de contexto', () => {
  const campuses = [{ id: 1, name: 'Santiago', country: 'CL', isActive: true, schedules: [{ dia: 'Domingo', hora: '11:00' }] }];
  const row = (over: any) => ({ tipo: 'encuentro', campusId: 1, campus: 'Santiago', modalidad: 'Presencial', estado: 'subido', encuentro: 'Encuentro Domingo 11:00 hrs', ...over });
  const records = [
    row({ id: 'a', fecha: '2026-12-27', asistencia: { auditorio: 900 }, voluntarios: { servicio: 50 }, presencial: { acepto: 30 }, nuevos: 120 }),
    row({ id: 'b', fecha: '2026-12-20', asistencia: { auditorio: 400 }, voluntarios: { servicio: 50 }, presencial: { acepto: 8 }, nuevos: 15 }),
    row({ id: 'c', fecha: '2026-12-27', encuentro: 'Encuentro Domingo 19:00 hrs', estado: 'enviado', asistencia: { auditorio: 10 }, nuevos: 99 }),
  ];
  const notas = [{ campusId: 1, campus: 'Santiago', semana: '2026-12-21', texto: 'Semana de Navidad: asistencia especial', inusual: true }];
  const r = buildWeeklyReport(records, campuses, '2026-12-27', { incluirPorRevisar: false, now: { date: '2027-01-02', time: '10:00' }, notas });

  it('suma personas nuevas solo de reportes que cuentan, por semana y campus', () => {
    expect(r.nuevas).toEqual({ anterior: 15, actual: 120, diferencia: 105 });
    expect(r.campus[0].nuevas).toEqual({ anterior: 15, actual: 120 });
    expect(r.notas).toHaveLength(1);
  });

  it('muestra la nota en rojo y la comparación con P.A.J. en el correo', () => {
    const html = renderWeeklyReportHtml(r, { avisos: false });
    expect(html).toContain('Notas de contexto');
    expect(html).toContain('Semana de Navidad: asistencia especial');
    expect(html).toContain('Personas nuevas y decisiones');
    expect(renderWeeklyReportText(r)).toContain('Personas nuevas: 120 (anterior 15)');
  });
});

describe('notas de contexto', () => {
  it('guarda el lunes de la semana elegida y lee vacío si falta la tabla', async () => {
    const query = vi.fn()
      .mockResolvedValueOnce({ rows: [{ id: '0b3c1b7e-6a63-4c1f-8f0e-111111111111' }] })
      .mockResolvedValueOnce({ rows: [{ id: '0b3c1b7e-6a63-4c1f-8f0e-111111111111', campus_id: 1, campus: 'Santiago', semana: '2026-12-21', text: 'Navidad', unusual: true, updated_at: '2026-12-01T00:00:00Z', autor: 'Camila Alarcón' }] });
    const service = new StatisticsNotesService({ query } as any);
    const saved = await service.save({ campusId: 1, semana: '2026-12-25', texto: ' Navidad ' }, 316);
    expect(query.mock.calls[0][1]).toEqual([1, '2026-12-21', 'Navidad', true, 316]);
    expect(saved).toMatchObject({ semana: '2026-12-21', hasta: '2026-12-27', inusual: true, autor: 'Camila Alarcón' });

    const missing = new StatisticsNotesService({ query: vi.fn().mockRejectedValue({ code: '42P01' }) } as any);
    await expect(missing.list('2026-12-01', '2026-12-31', null)).resolves.toEqual([]);
  });
});

describe('equipo de Estadísticas: dar y quitar acceso', () => {
  const role = { rows: [{ id: 25, name: 'Estadísticas' }] };
  it('asigna el rol del equipo y no toca a un administrador total', async () => {
    const query = vi.fn()
      .mockResolvedValueOnce(role)
      .mockResolvedValueOnce({ rows: [{ id: 75, status: 'active', roleId: 2, admin: false }] })
      .mockResolvedValueOnce({ rowCount: 1 })
      .mockResolvedValueOnce(role)
      .mockResolvedValueOnce({ rows: [{ id: 75, firstName: 'Ruben', lastName: 'Albornoz', email: 'r@x', status: 'active', campus: 'Santiago' }] });
    const team = new StatisticsTeamService({ query } as any);
    const out = await team.add(75);
    expect(query.mock.calls[2]).toEqual(['UPDATE arm_app.users SET "roleId" = $2, "updatedAt" = now() WHERE id = $1', [75, 25]]);
    expect(out.miembros).toEqual([{ id: 75, nombre: 'Ruben Albornoz', email: 'r@x', campus: 'Santiago', estado: 'active' }]);

    const admin = new StatisticsTeamService({ query: vi.fn().mockResolvedValueOnce(role).mockResolvedValueOnce({ rows: [{ id: 1, status: 'active', roleId: 1, admin: true }] }) } as any);
    await expect(admin.add(1)).rejects.toBeInstanceOf(ConflictException);
  });

  it('al quitar, vuelve al rol básico solo si estaba en el equipo', async () => {
    const query = vi.fn().mockResolvedValueOnce(role).mockResolvedValueOnce({ rows: [{ id: 2 }] }).mockResolvedValueOnce({ rowCount: 0 });
    await expect(new StatisticsTeamService({ query } as any).remove(9)).rejects.toBeInstanceOf(NotFoundException);
    expect(query.mock.calls[2][1]).toEqual([9, 25, 2]);
  });
});
