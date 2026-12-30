import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { birthdaysToGreet, BirthdayGreetingsService } from './birthday-greetings.service';

const SECRET = 'solo-para-pruebas-1234';
function setup(rows: any[], sendHtml = vi.fn().mockResolvedValue({ id: 'x' })) {
  const db = { query: vi.fn().mockResolvedValue({ rows }) };
  const mailer = { settings: () => ({ origin: 'https://example.com' }), sendHtml };
  const config = { get: () => SECRET };
  return { db, sendHtml, service: new BirthdayGreetingsService(db as any, mailer as any, config as any) };
}

describe('envío diario de cumpleaños', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('usa el día de Chile, no el de UTC', () => {
    expect(birthdaysToGreet(new Date('2027-01-01T02:00:00Z'))).toEqual({ year: 2026, days: ['12-31'] });
    expect(birthdaysToGreet(new Date('2027-01-01T12:00:00Z'))).toEqual({ year: 2027, days: ['01-01'] });
  });
  it('saluda a los nacidos el 29 de febrero el 1 de marzo solo si el año no es bisiesto', () => {
    expect(birthdaysToGreet(new Date('2027-03-01T12:00:00Z')).days).toEqual(['03-01', '02-29']);
    expect(birthdaysToGreet(new Date('2028-03-01T12:00:00Z')).days).toEqual(['03-01']);
    expect(birthdaysToGreet(new Date('2028-02-29T12:00:00Z')).days).toEqual(['02-29']);
  });
  it('envía un correo por persona, con su nombre preferido y clave única por año', async () => {
    const { service, sendHtml, db } = setup([{ id: 7, email: ' ana@example.com ', firstName: 'Ana María', preferredName: 'Anita' }, { id: 8, email: 'luis@example.com', firstName: 'Luis', preferredName: null }]);
    const run = service.runDaily(new Date('2026-12-30T12:00:00Z'));
    await vi.runAllTimersAsync();
    expect(await run).toEqual({ birthdays: 2, sent: 2 });
    expect(db.query.mock.calls[0][1]).toEqual([['12-30']]);
    expect(sendHtml.mock.calls.map(([m]) => [m.to, m.subject, m.idempotencyKey])).toEqual([
      [['ana@example.com'], 'Anita, ¡hoy celebramos tu vida! 🎈', 'birthday/7/2026'],
      [['luis@example.com'], 'Luis, ¡hoy celebramos tu vida! 🎈', 'birthday/8/2026'],
    ]);
  });
  it('si un correo falla, los demás igual se envían', async () => {
    const sendHtml = vi.fn().mockRejectedValueOnce(new Error('código 422')).mockResolvedValue({ id: 'x' });
    const { service } = setup([{ id: 1, email: 'a@example.com', firstName: 'A' }, { id: 2, email: 'b@example.com', firstName: 'B' }], sendHtml);
    const run = service.runDaily(new Date('2026-12-30T12:00:00Z'));
    await vi.runAllTimersAsync();
    expect(await run).toEqual({ birthdays: 2, sent: 1 });
  });
  it('sin el secreto de la tarea no se puede ejecutar', () => {
    const { service } = setup([]);
    expect(() => service.assertCron(undefined)).toThrow();
    expect(() => service.assertCron('Bearer otro')).toThrow();
    expect(() => service.assertCron(`Bearer ${SECRET}`)).not.toThrow();
  });
});
