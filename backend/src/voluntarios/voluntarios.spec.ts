import { describe, expect, it, vi } from 'vitest';
import { administra, encuentrosDe, fechaLarga, nivelEn, semanaIso, veTodo } from './voluntarios.rules';
import { VoluntariosService } from './voluntarios.service';

const campus = { id: 1, name: 'Santiago', isActive: true, adminIds: [2], pastorIds: ['3'], schedules: [
  { dia: 'Domingo', hora: '11:00', bloque: 'AM' }, { dia: 'Domingo', hora: '09:00', bloque: 'AM' }, { dia: 'Domingo', hora: '19:00', bloque: 'PM' }, { dia: 'Miércoles', hora: '20:00' },
] };

describe('voluntarios: quién gestiona', () => {
  it('el nivel sale del nombramiento en el campus, no del campus del perfil', () => {
    expect(nivelEn({ sub: 9, permissions: ['*'] }, campus, false)).toBe('total');
    expect(nivelEn({ sub: '2' }, campus, true)).toBe('admin');
    expect(nivelEn({ sub: 3 }, campus, true)).toBe('pastor');
    expect(nivelEn({ sub: 4 }, campus, true)).toBe('lider');
    expect(nivelEn({ sub: 4, campusId: 1, permissions: ['encuentros:review'] }, campus, false)).toBeNull();
    expect(nivelEn({ sub: 4 }, { ...campus, adminIds: null, pastorIds: undefined }, false)).toBeNull();
  });
  it('el pastor consulta todo el campus pero no asigna', () => {
    expect([administra('total'), administra('admin'), administra('pastor'), administra('lider'), administra(null)]).toEqual([true, true, false, false, false]);
    expect([veTodo('pastor'), veTodo('lider')]).toEqual([true, false]);
  });
});

describe('voluntarios: semana', () => {
  it('numera la semana ISO también en el cambio de año', () => {
    expect(semanaIso('2026-12-21')).toBe('2026-W52');
    expect(semanaIso('2026-12-28')).toBe('2026-W53');
    expect(semanaIso('2027-01-04')).toBe('2027-W01');
    expect(semanaIso('2024-12-30')).toBe('2025-W01');
  });
  it('agrupa los horarios del mismo bloque en un turno', () => {
    expect(encuentrosDe(campus, '2026-12-28')).toEqual([
      { id: '2026-12-30|Miércoles_20:00', fecha: '2026-12-30', clave: 'Miércoles_20:00', etiqueta: 'Miércoles 20:00', horas: '20:00' },
      { id: '2027-01-03|Domingo_AM', fecha: '2027-01-03', clave: 'Domingo_AM', etiqueta: 'Domingo AM', horas: '09:00 · 11:00' },
      { id: '2027-01-03|Domingo_PM', fecha: '2027-01-03', clave: 'Domingo_PM', etiqueta: 'Domingo PM', horas: '19:00' },
    ]);
    expect(encuentrosDe({ ...campus, schedules: null }, '2026-12-28')).toEqual([]);
  });
  it('escribe la fecha en los avisos', () => expect(fechaLarga('2027-01-03')).toBe('domingo 3 de enero'));
});

describe('voluntarios: permisos en el servicio', () => {
  const equipo = '11111111-1111-4111-8111-111111111111';
  function service(lidera: boolean) {
    const query = vi.fn(async (sql: string) => {
      if (sql.includes('FROM arm_app.volunteer_teams WHERE id')) return { rows: [{ id: equipo, campus_id: '1', name: 'Kids', area_key: null, is_active: true }] };
      if (sql.includes('m.role FROM arm_app.volunteer_members')) return { rows: lidera ? [{ id: equipo, name: 'Kids', campus_id: '1', role: 'lider' }] : [] };
      return { rows: [] };
    });
    const transaction = vi.fn();
    return { transaction, svc: new VoluntariosService({ query, transaction } as any, { findAll: async () => [campus] } as any, { findActive: async () => [] } as any) };
  }
  const estado = (p: Promise<unknown>) => p.then(() => 200, (e) => e.getStatus?.() ?? e);

  it('el líder no asigna personas ni nombra responsables', async () => {
    const { svc, transaction } = service(true);
    expect(await estado(svc.asignar({ sub: 4 }, equipo, 5, 'voluntario'))).toBe(403);
    expect(await estado(svc.quitar({ sub: 4 }, equipo, 5))).toBe(403);
    expect(await estado(svc.personas({ sub: 4 }, 1, false))).toBe(403);
    expect(await estado(svc.crearEquipo({ sub: 4 }, { campusId: 1, nombre: 'Nuevo' }))).toBe(403);
    expect(await estado(svc.responsable({ sub: 2 }, 1, { personaId: 5, tipo: 'admin', activo: true }))).toBe(403);
    expect(transaction).not.toHaveBeenCalled();
  });
  it('el pastor no prepara convocatorias y un voluntario no abre la planilla', async () => {
    const dto = { semana: '2099-01-05', mensaje: '', asignaciones: [], publicar: false, version: null };
    expect(await estado(service(false).svc.guardar({ sub: 3 }, equipo, { ...dto, semana: new Date().toISOString().slice(0, 10) }))).toBe(403);
    expect(await estado(service(false).svc.semanaEquipo({ sub: 5 }, equipo, '2026-12-28'))).toBe(403);
    expect(await estado(service(true).svc.semanaEquipo({ sub: 4 }, equipo, '2026-12-28'))).toBe(200);
    expect(await estado(service(true).svc.guardar({ sub: 4 }, equipo, dto))).toBe(400);
  });
});
