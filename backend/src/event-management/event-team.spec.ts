import { describe, expect, it, vi } from 'vitest';
import { EventTeamService, levelOf, teamScope } from './event-team.service';
import { withGrants } from '../common/permissions';
import { PostgresJwtStrategy } from '../auth/strategies/postgres-jwt.strategy';

const person = (o: Record<string, unknown> = {}) => ({ id: 9, nombre: 'Ana Pérez', email: 'ana@example.invalid', campus_id: 3, campus: 'Puente Alto', rol: 'Líder', role_permissions: ['encuentros:create'], role_active: true, grants: [], ...o });

function service(target: Record<string, unknown> | null) {
  const client = { query: vi.fn().mockResolvedValue({ rows: [] }) };
  const db = {
    query: vi.fn(async (sql: string) => {
      if (sql.includes('SELECT status FROM arm_app.users')) return { rows: [{ status: 'active' }] };
      if (sql.includes('WHERE u.id = $1')) return { rows: target ? [target] : [] };
      return { rows: [] };
    }),
    transaction: (fn: any) => fn(client),
  };
  return { svc: new EventTeamService(db as any), db, client };
}

describe('Equipo de eventos', () => {
  it('reconoce el nivel por permisos, incluido el comodín', () => {
    expect(levelOf(['*'])).toBe('admin');
    expect(levelOf(['eventos:*'])).toBe('admin');
    expect(levelOf(['eventos:manageCampus', 'eventos:checkin'])).toBe('campus');
    expect(levelOf(['eventos:checkin'])).toBe('puerta');
    expect(levelOf(['eventos:refund'])).toBeNull();
    expect(levelOf(['encuentros:create'])).toBeNull();
  });

  it('decide el ámbito de quien administra el equipo', () => {
    expect(teamScope({ sub: 1, permissions: ['*'] }).full).toBe(true);
    expect(teamScope({ sub: 1, permissions: ['eventos:manageAll'] }).full).toBe(true);
    expect(teamScope({ sub: 1, campusId: 3, permissions: ['eventos:manageCampus'] })).toEqual({ full: false, campusId: 3, levels: ['organizador', 'puerta'] });
    expect(() => teamScope({ sub: 1, permissions: ['eventos:checkin'] })).toThrow(/No tienes acceso/);
  });

  it('suma el acceso sin tocar el rol de la persona', async () => {
    const { svc, client, db } = service(person());
    await svc.setLevel({ sub: 1, permissions: ['eventos:manageAll'] }, 9, 'admin');
    const sql = client.query.mock.calls.map((c) => [c[0], c[1]]);
    expect(sql[0][0]).toContain('DELETE FROM arm_app.user_permission_grants');
    expect(sql.slice(1).map((c) => c[1])).toEqual([[9, 'eventos:manageAll', 1], [9, 'eventos:refund', 1]]);
    expect(db.query.mock.calls.some((c) => String(c[0]).includes('UPDATE arm_app.users'))).toBe(false);
  });

  it('un administrador de campus solo suma puerta u organizador de su campus', async () => {
    const actor = { sub: 2, campusId: 3, permissions: ['eventos:manageCampus'] };
    await expect(service(person()).svc.setLevel(actor, 9, 'campus')).rejects.toThrow(/solo lo asigna/);
    await expect(service(person({ campus_id: 4 })).svc.setLevel(actor, 9, 'puerta')).rejects.toThrow(/de tu campus/);
    await expect(service(person({ grants: ['eventos:manageAll'] })).svc.remove(actor, 9)).rejects.toThrow(/administrador general/);
    const ok = service(person());
    await ok.svc.setLevel(actor, 9, 'puerta');
    expect(ok.client.query.mock.calls.at(-1)?.[1]).toEqual([9, 'eventos:checkin', 2]);
  });

  it('no cambia a administradores del sistema ni da nivel campus sin campus', async () => {
    const actor = { sub: 1, permissions: ['*'] };
    await expect(service(person({ role_permissions: ['*'] })).svc.setLevel(actor, 9, 'puerta')).rejects.toThrow(/administrador del sistema/);
    await expect(service(person({ campus_id: null })).svc.setLevel(actor, 9, 'campus')).rejects.toThrow(/no tiene campus/);
    await expect(service(null).svc.setLevel(actor, 9, 'puerta')).rejects.toThrow(/no encontrada/);
  });

  it('los accesos se suman a los permisos del rol en cada solicitud, pero no al simular un rol', async () => {
    expect(withGrants(['encuentros:create'], ['eventos:checkin', 'encuentros:create'])).toEqual(['encuentros:create', 'eventos:checkin']);
    const auth = {
      isTokenRevoked: vi.fn().mockResolvedValue(false),
      getMe: vi.fn().mockResolvedValue({ status: 'active', email: 'a@example.invalid', roleId: 2, campusId: 3, permissions: ['encuentros:create', 'eventos:checkin'], role: { name: 'admin' } }),
      getRole: vi.fn().mockResolvedValue({ id: 2, name: 'Líder', permissions: ['encuentros:create'] }),
    };
    const strategy = new PostgresJwtStrategy({ get: () => 'x'.repeat(40) } as any, auth as any);
    expect((await strategy.validate({ sub: 1, jti: 't' })).permissions).toEqual(['encuentros:create', 'eventos:checkin']);
    expect((await strategy.validate({ sub: 1, jti: 't', impersonating: true, roleId: 2 })).permissions).toEqual(['encuentros:create']);
  });
});
