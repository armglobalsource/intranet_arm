import { describe, expect, it } from 'vitest';
import { renderBirthdayEmail } from './birthday-email';

const base = { firstName: 'Ana', origin: 'https://example.com' };

describe('saludo de cumpleaños', () => {
  it('saluda por el nombre y firman los Pastores Principales', () => {
    const mail = renderBirthdayEmail(base);
    expect(mail.subject).toBe('Ana, ¡hoy celebramos tu vida! 🎈');
    for (const body of [mail.html, mail.text]) {
      expect(body).toContain('¡Feliz cumpleaños, Ana!');
      expect(body).toContain('Gracias por ser parte de esta casa tal como eres');
      expect(body).toContain('Patricio y Patricia');
    }
    expect(mail.html).toContain('https://example.com/correo-cumpleanos.png');
  });
  it('permite cambiar quién firma', () => {
    const mail = renderBirthdayEmail({ ...base, pastors: 'Ps. Uno y Ps. Dos' });
    expect(mail.text).toContain('Ps. Uno y Ps. Dos\nPastores Principales · ARM Global');
    expect(mail.html).not.toContain('Patricio y Patricia');
  });
  it('escapa el nombre y deja el asunto en una sola línea', () => {
    const mail = renderBirthdayEmail({ ...base, firstName: ' <b>Ana</b>\r\nBcc: x ' });
    expect(mail.html).not.toContain('<b>Ana');
    expect(mail.subject).not.toMatch(/[\r\n]/);
  });
});
