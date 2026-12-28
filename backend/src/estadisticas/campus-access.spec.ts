import { describe, expect, it, vi } from 'vitest';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { CampusAccessService, funcionesDe } from './campus-access.service';
import { SaveCampusAccessDto } from './dto/statistics-admin.dto';
import { PostgresAuthService } from '../auth/postgres-auth.service';
import { PostgresNotificationsService } from '../notifications/postgres-notifications.service';

function setup({ user = { id: 9, status: 'active', campusId: '2', admin: false } as any, campus = { id: 3 } as any, people = [] as any[] } = {}) {
  const client = { query: vi.fn(async (sql: string, _values?: any[]) => {
    if (/FOR UPDATE/.test(sql)) return { rows: user ? [user] : [] };
    if (/FROM arm_app\.campuses/.test(sql)) return { rows: campus ? [campus] : [] };
    return { rows: [], rowCount: 1 };
  }) };
  const query = vi.fn(async (sql: string, _values?: any[]) => {
    if (/^DELETE/.test(sql)) return { rows: [], rowCount: 0 };
    return { rows: /FROM arm_app\.users/.test(sql) ? people : [{ id: '3', name: 'Punta Arenas' }] };
  });
  const service = new CampusAccessService({ query, transaction: (fn: any) => fn(client) } as any);
  const writes = () => client.query.mock.calls.filter(([sql]) => /^(UPDATE|DELETE|INSERT)/.test(sql));
  return { service, writes };
}
const row = (over: any = {}) => ({ id: '9', nombre: 'Persona Uno', email: 'a@x', rol: 'user', own_campus: '3', campus_id: '3', campus: 'Punta Arenas', permissions: ['encuentros:create', 'encuentros:view'], role_permissions: ['content:view'], campus_admin: false, ...over });

describe('funciones por campus', () => {
  it('reconoce las funciones por sus permisos', () => {
    expect(funcionesDe(['encuentros:create'])).toEqual([]);
    expect(funcionesDe(['encuentros:create', 'encuentros:view', 'conexion:review'])).toEqual(['registrar', 'aprobarConexion']);
    expect(funcionesDe(['encuentros:*'])).toEqual(['registrar', 'aprobar']);
  });

  it('asigna el campus y las funciones sin tocar el rol', async () => {
    const { service, writes } = setup();
    await service.save(1, 9, 3, ['registrar', 'conexion']);
    const sql = writes();
    expect(sql[0]).toEqual(['UPDATE arm_app.users SET "campusId" = $2, "updatedAt" = now() WHERE id = $1', [9, 3]]);
    expect(sql[1][0]).toContain('DELETE FROM arm_app.campus_access');
    expect(sql[2][1]).toEqual([9, 3, ['encuentros:create', 'encuentros:view', 'conexion:report'], 1]);
    expect(sql.some(([s]) => /roleId/.test(s))).toBe(false);
    const same = setup({ campus: { id: 2 } });
    await same.service.save(1, 9, 2, ['ver']);
    expect(same.writes().some(([s]) => /^UPDATE/.test(s))).toBe(false);
  });

  it('rechaza sin funciones, cuentas inactivas, administradores y campus que no existen', async () => {
    await expect(setup().service.save(1, 9, 3, [])).rejects.toThrow('al menos una');
    await expect(setup({ user: null }).service.save(1, 9, 3, ['ver'])).rejects.toThrow('no encontrada');
    await expect(setup({ user: { id: 9, status: 'pending' } }).service.save(1, 9, 3, ['ver'])).rejects.toThrow('no está activa');
    await expect(setup({ user: { id: 9, status: 'active', admin: true } }).service.save(1, 9, 3, ['ver'])).rejects.toThrow('administrador del sistema');
    const bad = setup({ campus: null });
    await expect(bad.service.save(1, 9, 99, ['ver'])).rejects.toThrow('campus activo');
    expect(bad.writes()).toEqual([]);
    await expect(setup().service.remove(9)).rejects.toThrow('no tiene funciones');
    const check = (dto: any) => validateSync(plainToInstance(SaveCampusAccessDto, dto)).length;
    expect(check({ campusId: 3, funciones: ['ver'] })).toBe(0);
    expect(check({ campusId: 3, funciones: ['roles:manage'] })).toBe(1);
  });

  it('distingue lo dado aquí, lo que trae el rol y a quien cambió de campus', async () => {
    const { service } = setup({ people: [row(), row({ id: '10', own_campus: '5' }), row({ id: '11', campus_id: null, permissions: [], role_permissions: ['conexion:report'], campus_admin: true }), row({ id: '12', campus_id: null, permissions: [], role_permissions: ['encuentros:create'] })] });
    const { personas, campus } = await service.list();
    expect(campus).toEqual([{ id: 3, nombre: 'Punta Arenas' }]);
    expect(personas.map((p) => [p.id, p.funciones, p.porRol, p.enPausa])).toEqual([[9, ['registrar'], [], false], [10, ['registrar'], [], true], [11, [], ['aprobar', 'conexion', 'aprobarConexion'], false]]);
  });

  it('avisa con claridad si la tabla aún no existe', async () => {
    const fail = vi.fn().mockRejectedValue(Object.assign(new Error('x'), { code: '42P01' }));
    await expect(new CampusAccessService({ query: fail, transaction: fail } as any).list()).rejects.toThrow('aún no están habilitadas');
  });

  it('la sesión suma las funciones solo del campus vigente y tolera que falte la tabla', async () => {
    const query = vi.fn(async (sql: string) => {
      if (/campus_access/.test(sql)) return { rows: [{ permission: 'encuentros:create' }] };
      throw Object.assign(new Error('x'), { code: '42P01' });
    });
    const auth = new PostgresAuthService({ query } as any, {} as any, {} as any, {} as any, {} as any);
    expect(await auth.grantsFor(9)).toEqual(['encuentros:create']);
    expect(query.mock.calls.find(([s]) => /campus_access/.test(s))![0]).toContain('u."campusId"=a.campus_id');
  });

  it('los avisos por revisar llegan también a quien aprueba por función', async () => {
    const inserted: any[] = [];
    const db = {
      query: vi.fn(async (sql: string) => ({ rows: /campus_access/.test(sql) ? [{ user_id: '9' }] : [{ id: '9', campusId: '3', permissions: [] }, { id: '10', campusId: '3', permissions: [] }] })),
      transaction: (fn: any) => fn({ query: vi.fn(async (sql: string, values: any[]) => { inserted.push([sql, values]); return { rows: [{ id: 1 }], rowCount: 1 }; }) }),
    };
    await new PostgresNotificationsService(db as any).createForCampusPermission(3, 'encuentros:review', [], { title: 'Por revisar' } as any);
    expect(inserted).toHaveLength(1);
    expect(inserted[0][1]).toContain(9);
  });
});
