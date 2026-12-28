import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { ConexionService } from './conexion.service';
import { encuentrosDeSemana, problema, totales, type EncuentroConexion } from './conexion.report';
import { GuardarConexionDto } from './dto/conexion.dto';
import { canReview } from '../encuentros/encuentros.review';
import { PERMISSION_CATALOG } from '../common/permissions';

const campus = { id: 5, name: 'Campus Demo', isActive: true, adminIds: [90], schedules: [
  { dia: 'Miércoles', hora: '06:00', fichaType: 'oracion' }, { dia: 'Jueves', hora: '20:00' }, { dia: 'Domingo', hora: '19:00' }, { dia: 'Domingo', hora: '11:00' }] };
const other = { ...campus, id: 6, name: 'Otro Campus', adminIds: [] };
const LUNES = '2026-12-21';
const AM = 'Encuentro Domingo 11:00 hrs', PM = 'Encuentro Domingo 19:00 hrs', JUE = 'Encuentro Jueves 20:00 hrs';
// El reporte de ejemplo del equipo, con nombres ficticios.
const encuentros: EncuentroConexion[] = [
  { fecha: '2026-12-24', encuentro: JUE, sinNuevos: true, nuevos: [] },
  { fecha: '2026-12-27', encuentro: AM, sinNuevos: false, nuevos: [
    { grupo: 'hombre', via: 'amigos_familia', nombre: 'Persona Uno', detalle: 'Una amiga' },
    { grupo: 'mujer', via: 'redes_sociales', nombre: 'Persona Dos' },
    { grupo: 'mujer', via: 'regalo_mil_sonrisas', nombre: 'Persona Tres' },
    { grupo: 'nino', via: 'regalo_mil_sonrisas', detalle: 'Vino con Persona Tres' }] },
  { fecha: '2026-12-27', encuentro: PM, sinNuevos: false, nuevos: [
    { grupo: 'hombre', via: 'grupo_pequeno', nombre: 'Persona Cuatro' }, { grupo: 'hombre', via: 'amigos_familia', nombre: 'Persona Cinco' }] },
];
const full = { lideres: 'Líder A y Líder B', encuentros, paso1: 5, paso2: 0 };
const dto = (over: any = {}) => ({ campusId: 5, semana: '2026-12-27', ...full, enviar: true, version: null, ...over });
const ID = '0b3c1b7e-6a63-4c1f-8f0e-111111111111';
const row = (over: any = {}) => ({ id: ID, campus_id: '5', semana: LUNES, status: 'subido', leaders: full.lideres, encounters: encuentros, step_one: 5, step_two: 0, observation: null, version: 3, submitted_by: '7', updated_at: '2026-12-28T00:00:00Z', ...over });

const team = { sub: 7, email: 'equipo@x', campusId: 5, permissions: ['conexion:report'] };
const admin = { sub: 90, email: 'admin@x', campusId: 9, permissions: [] };
const stats = { sub: 75, email: 'stats@x', campusId: 1, permissions: ['estadisticas:view', 'estadisticas:viewAll', 'estadisticas:manage'] };
const viewer = { sub: 8, email: 've@x', campusId: 5, permissions: ['estadisticas:view'] };

function setup(current: any = null, general: any[] = []) {
  const state = { row: current, writes: [] as any[][] };
  const query = vi.fn(async (sql: string, values: any[]) => {
    if (/^\s*(INSERT|UPDATE)/.test(sql)) { state.writes.push([sql, values]); return { rows: [{ id: ID }] }; }
    if (/SELECT leaders/.test(sql)) return { rows: [] };
    if (/status='subido'/.test(sql)) return { rows: state.row?.status === 'subido' ? [state.row] : [] };
    return { rows: state.row ? [state.row] : [] };
  });
  const campuses = { findAll: vi.fn(async () => [campus, other]), findOne: vi.fn(async (id: number) => [campus, other].find((c) => c.id === id)) };
  const notifications = { createForCampusPermission: vi.fn(), create: vi.fn() };
  const service = new ConexionService({ query } as any, campuses as any, { list: vi.fn(async () => general) } as any, notifications as any);
  return { service, state, query, notifications };
}

beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date('2026-12-28T15:00:00Z')); });
afterEach(() => vi.useRealTimers());

describe('reglas del reporte de Conexión', () => {
  it('propone los encuentros de la semana en orden y sin los de oración', () => {
    expect(encuentrosDeSemana(campus, LUNES)).toEqual([{ fecha: '2026-12-24', encuentro: JUE }, { fecha: '2026-12-27', encuentro: AM }, { fecha: '2026-12-27', encuentro: PM }]);
  });

  it('suma el ejemplo igual que el resumen hecho a mano', () => {
    expect(totales(full)).toEqual({ nuevos: 6, grupos: { hombre: 3, mujer: 2, joven: 0, nino: 1 },
      vias: { amigos_familia: 2, redes_sociales: 1, grupo_pequeno: 1, regalo_mil_sonrisas: 2, otro: 0 }, paso1: 5, paso2: 0 });
  });

  it('guarda avances, pero solo envía la semana completa', () => {
    const check = (over: any, enviar = true) => problema(campus, LUNES, '2026-12-28', { ...full, ...over }, enviar);
    expect(check({})).toBeNull();
    expect(check({ encuentros: encuentros.slice(0, 1), lideres: '', paso1: null }, false)).toBeNull();
    expect(check({ encuentros: encuentros.slice(0, 2) })).toContain(PM);
    expect(check({ encuentros: [{ ...encuentros[0], sinNuevos: false }, ...encuentros.slice(1)] })).toMatch(/Sin nuevos/);
    expect(check({ paso2: null })).toMatch(/Paso 2/);
    expect(check({ lideres: ' ' })).toMatch(/lideraron/);
    expect(check({ encuentros: [...encuentros, { ...encuentros[1], encuentro: 'encuentro domingo 11:00 HRS' }] }, false)).toMatch(/repetido/);
    expect(check({ encuentros: [{ ...encuentros[0], fecha: '2026-12-20' }] }, false)).toMatch(/no pertenece/);
    expect(check({ encuentros: [{ ...encuentros[1], nuevos: [{ grupo: 'joven', via: 'otro' }] }] }, false)).toMatch(/Otro/);
    expect(problema(campus, LUNES, '2026-12-24', full, false)).toMatch(/todavía no ocurre/);
    expect(problema(campus, '2027-01-04', '2026-12-28', { ...full, encuentros: [] }, false)).toMatch(/no empieza/);
  });

  it('la API rechaza grupos, vías, cantidades y campos que no existen', () => {
    const errors = (value: any) => validateSync(plainToInstance(GuardarConexionDto, value, { enableImplicitConversion: true }), { whitelist: true, forbidNonWhitelisted: true });
    expect(errors(dto())).toHaveLength(0);
    expect(errors(dto({ paso1: null, paso2: null, enviar: false }))).toHaveLength(0);
    expect(errors(dto({ paso1: -1 }))).toHaveLength(1);
    expect(errors(dto({ estado: 'subido' }))).toHaveLength(1);
    const person = (p: any) => dto({ encuentros: [{ ...encuentros[1], nuevos: [p] }] });
    expect(errors(person({ grupo: 'otro', via: 'redes_sociales' }))).toHaveLength(1);
    expect(errors(person({ grupo: 'mujer', via: 'tv' }))).toHaveLength(1);
    expect(errors(person({ grupo: 'mujer', via: 'redes_sociales', telefono: '9' }))).toHaveLength(1);
  });
});

describe('permisos por campus', () => {
  it('existe el permiso para el equipo', () => expect((PERMISSION_CATALOG as any).conexion.actions.report).toMatch(/Conexión/));

  it('el equipo ingresa solo su campus y quien ve cifras no puede guardar', async () => {
    const { service, state, notifications } = setup();
    await service.guardar(team, dto() as any);
    expect(state.writes[0][1].slice(0, 4)).toEqual([5, LUNES, 'enviado', full.lideres]);
    expect(notifications.createForCampusPermission).toHaveBeenCalledWith(5, ['encuentros:review', 'conexion:review'], [90], expect.objectContaining({ link: expect.stringContaining('semana=2026-12-21') }));
    // Los avisos no llevan nombres de personas nuevas.
    expect(JSON.stringify(notifications.createForCampusPermission.mock.calls)).not.toContain('Persona');
    await expect(service.guardar(team, dto({ campusId: 6 }) as any)).rejects.toThrow('No puedes ingresar');
    await expect(service.semana(team, '6', LUNES)).rejects.toThrow('No tienes acceso');
    for (const user of [stats, viewer]) await expect(service.guardar(user, dto() as any)).rejects.toThrow('No puedes ingresar');
    await expect(service.recientes({ sub: 1, email: 'x', campusId: 5, permissions: ['encuentros:create'] })).rejects.toThrow('No tienes acceso');
    expect(state.writes).toHaveLength(1);
  });

  it('los nombres solo los ven el equipo y el administrador del campus', async () => {
    const { service } = setup(row());
    for (const user of [team, admin]) expect(JSON.stringify((await service.semana(user, '5', LUNES)).reporte)).toContain('Persona Uno');
    for (const user of [stats, viewer]) {
      const r = await service.semana(user, '5', LUNES);
      expect(JSON.stringify(r)).not.toMatch(/Persona|amiga/);
      expect(r.reporte!.totales.nuevos).toBe(6);
      expect(r.puede).toEqual({ editar: false, revisar: false, nombres: false });
    }
  });

  it('un borrador no lo ve quien solo consulta cifras', async () => {
    const { service } = setup(row({ status: 'borrador' }));
    expect((await service.semana(viewer, '5', LUNES)).reporte).toBeNull();
    expect(await service.recientes(viewer)).toEqual([]);
    expect(await service.recientes(team)).toHaveLength(1);
  });
});

describe('flujo y convivencia con el reporte general', () => {
  it('lo subido no lo modifica el equipo; lo enviado no puede quedar incompleto', async () => {
    await expect(setup(row()).service.guardar(team, dto({ version: 3 }) as any)).rejects.toThrow('ya fue subido');
    await expect(setup(row({ status: 'enviado' })).service.guardar(team, dto({ version: 3, enviar: false, encuentros: [] }) as any)).rejects.toThrow('Falta');
    const admins = setup(row());
    await admins.service.guardar(admin, dto({ version: 3, enviar: false }) as any);
    expect(admins.state.writes[0][1][2]).toBe('subido');
  });

  it('avisa si otra persona guardó antes', async () => {
    const { service, state } = setup(row({ status: 'borrador' }));
    await expect(service.guardar(team, dto({ version: 2 }) as any)).rejects.toThrow('Otra persona');
    await expect(service.guardar(team, dto({ version: null }) as any)).rejects.toThrow('Otra persona');
    expect(state.writes).toHaveLength(0);
  });

  it('«Aprobar Conexión» revisa solo su campus y no da nada en los reportes generales', async () => {
    const lead = { ...team, sub: 8, permissions: ['conexion:report', 'conexion:review'] };
    const { service } = setup(row({ status: 'enviado' }));
    expect((await service.semana(lead, undefined, '2026-12-21')).puede).toEqual({ editar: true, revisar: true, nombres: true });
    await service.revisar(lead, ID, 3, null);
    await expect(service.revisar({ ...lead, campusId: 6 }, ID, 3, null)).rejects.toThrow('Solo quien aprueba');
    expect(canReview(lead, { id: 5, adminIds: [] })).toBe(false);
  });

  it('solo el administrador del campus sube o devuelve lo que está por revisar', async () => {
    const { service, state, notifications } = setup(row({ status: 'enviado' }));
    for (const user of [team, stats]) await expect(service.revisar(user, ID, 3, null)).rejects.toThrow('Solo quien aprueba');
    await service.revisar(admin, ID, 3, null);
    expect(state.writes[0][1]).toEqual([ID, 3, 'subido', null, 90]);
    await service.revisar(admin, ID, 3, 'Falta el jueves');
    expect(state.writes[1][1]).toEqual([ID, 3, 'observado', 'Falta el jueves', 90]);
    expect(notifications.create).toHaveBeenCalledWith(expect.objectContaining({ userId: 7 }), 90);
    await expect(service.revisar(admin, ID, 3, ' ')).rejects.toThrow('Escribe qué');
    await expect(setup(row({ status: 'borrador' })).service.revisar(admin, ID, 3, null)).rejects.toThrow('no está por revisar');
  });

  it('muestra al lado lo que informó el reporte general, sin sumarlo', async () => {
    const { service } = setup(row(), [{ fecha: '2026-12-27', encuentro: AM, tipo: 'encuentro', nuevos: 5, estado: 'subido' }, { fecha: '2026-12-27', encuentro: PM, tipo: 'encuentro', estado: 'enviado' }]);
    const r = await service.semana(team, '5', LUNES);
    expect(r.general.map((g) => [g.nuevos, g.estado])).toEqual([[null, null], [5, 'subido'], [null, 'enviado']]);
    expect(r.reporte!.totales.nuevos).toBe(6);
  });

  it('el resumen cuenta cada persona por la fecha de su encuentro y los pasos por su semana', async () => {
    const { service } = setup(row());
    expect((await service.resumen(viewer, '2026-12-01', '2026-12-31')).campus).toMatchObject([{ campusId: 5, reportes: 1, totales: { nuevos: 6, paso1: 5 } }]);
    const parcial = await service.resumen(viewer, '2026-12-25', '2026-12-31');
    expect(parcial.totales).toMatchObject({ nuevos: 6, paso1: 0 });
    expect((await service.resumen(viewer, '2026-12-20', '2026-12-25')).totales).toMatchObject({ nuevos: 0, paso1: 5 });
    await expect(service.resumen(viewer, '2026-12-31', '2026-12-01')).rejects.toThrow('Rango');
  });

  it('sin la migración, Estadísticas sigue funcionando y la pantalla lo explica', async () => {
    const { service, query } = setup();
    query.mockRejectedValue({ code: '42P01' });
    expect(await service.resumen(viewer, '2026-12-01', '2026-12-31')).toMatchObject({ habilitado: false, totales: { nuevos: 0 } });
    await expect(service.semana(team, '5', LUNES)).rejects.toThrow('aún no está habilitado');
  });
});
