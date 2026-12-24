import { afterEach, describe, expect, it, vi } from 'vitest';
import { ResendMailerService } from '../auth/resend-mailer.service';
import { armarCorreo, avisoAutorizado, bajaValida, claveGrupo, clicValido, datoPendiente, esRobot, leerAviso, urlAvisos, enlacesBaja, errorHtml } from './mailing.rules';
import { MailingService } from './mailing.service';

const SECRETO = 's'.repeat(40);
const config = { get: (k: string) => ({ JWT_SECRET: SECRETO, FRONTEND_URL: 'https://example.com', RESEND_API_KEY: 'test-only', RESEND_FROM_EMAIL: 'ARM <avisos@example.invalid>' } as Record<string, string>)[k] };
const HTML = `<html><body><p>Hola {{nombre}}, te esperamos este domingo en tu campus.</p></body></html>`;
const personas = (n: number) => Array.from({ length: n }, (_, i) => ({ id: String(i + 1), email: `p${i + 1}@example.invalid`, nombre: `Persona ${i + 1}` }));
afterEach(() => vi.unstubAllGlobals());

describe('Mailing: armado del correo', () => {
  it('personaliza, escapa el nombre y agrega el pie de baja dentro del cuerpo', () => {
    const c = armarCorreo(HTML, { id: 7, email: 'ana@example.invalid', nombre: 'Ana <b> $& Díaz' }, 'https://example.com', SECRETO);
    expect(c.html).toContain('Hola Ana &lt;b&gt; $&amp; Díaz');
    expect(c.html.indexOf('No quiero recibir')).toBeLessThan(c.html.indexOf('</body>'));
    expect(c.headers['List-Unsubscribe']).toMatch(/^<https:\/\/example\.com\/api\/v1\/mailing-baja\?d=7&t=/);
    expect(c.html).not.toContain('ana@example.invalid'); // el enlace no expone el correo
    expect(armarCorreo(HTML, { id: 7, email: 'x@example.invalid', nombre: null }, 'https://example.com', SECRETO).html).toContain('Hola familia ARM');
  });
  it('solo acepta enlaces de baja firmados', () => {
    const q = new URL(enlacesBaja('https://example.com', SECRETO, 7).pagina).searchParams;
    expect(bajaValida(SECRETO, '7', q.get('t'))).toBe(true);
    expect(bajaValida(SECRETO, '8', q.get('t'))).toBe(false);
    expect(bajaValida('otro', '7', q.get('t'))).toBe(false);
    expect(bajaValida(SECRETO, ['7'], q.get('t'))).toBe(false);
    expect(bajaValida(SECRETO, '7', undefined)).toBe(false);
  });
  it('rechaza HTML vacío, con código, con formularios o demasiado grande', () => {
    expect(errorHtml(HTML)).toBeNull();
    expect(errorHtml('hola')).toMatch(/Pega o sube/);
    expect(errorHtml(HTML + '<script>1</script>')).toMatch(/script/);
    expect(errorHtml(HTML + '<form>')).toMatch(/formulario/);
    expect(errorHtml(HTML + 'x'.repeat(95_000))).toMatch(/demasiado grande/);
  });
  it('rechaza imágenes sin publicar y detecta datos sin completar', () => {
    expect(errorHtml(HTML + '<img src="imagenes/portada.jpg">')).toMatch(/imagenes\/portada\.jpg/);
    expect(errorHtml(HTML + '<img src="data:image/png;base64,AAAA">')).toMatch(/incrustada/);
    expect(errorHtml(HTML + '<img src="https://example.com/a.jpg"><td background="https://example.com/b.jpg">')).toBeNull();
    expect(datoPendiente('nos vemos a las [PONER HORA]')).toBe('[PONER HORA]');
    expect(datoPendiente(HTML)).toBeNull();
  });
  it('registra clics con enlaces firmados que solo llevan a su destino', async () => {
    const correo = HTML.replace('</p>', '</p><a class="x" href="https://youtu.be/abc?a=1&amp;b=2"><img src="https://example.com/i.png"></a><a href="mailto:x@example.invalid">c</a>');
    const { html } = armarCorreo(correo, { id: 7, email: 'ana@example.invalid', nombre: 'Ana' }, 'https://example.com', SECRETO);
    const link = new URL(/<a class="x" href="([^"]+)"/.exec(html)![1].replace(/&amp;/g, '&'));
    expect(link.origin + link.pathname).toBe('https://example.com/api/v1/mailing-clic');
    const [d, u, t] = ['d', 'u', 't'].map((k) => link.searchParams.get(k)!);
    expect([d, u]).toEqual(['7', 'https://youtu.be/abc?a=1&b=2']);
    expect(html).toContain('src="https://example.com/i.png"');
    expect(html).toContain('href="mailto:x@example.invalid"');
    expect(html).toMatch(/href="https:\/\/example\.com\/mailing\/baja/); // la baja no pasa por el registro
    expect(clicValido(SECRETO, d, u, t)).toBe(true);
    expect(clicValido(SECRETO, d, 'https://malo.example', t)).toBe(false);
    expect(clicValido(SECRETO, '8', u, t)).toBe(false);
    expect(clicValido(SECRETO, d, undefined, t)).toBe(false);

    const db = { query: vi.fn(async () => { throw new Error('sin base'); }) };
    const svc = new MailingService(db as any, {} as any, config as any);
    expect(await svc.clic(d, u, t, 'Mozilla/5.0 (iPhone)')).toBe(u); // aunque falle el registro
    expect(db.query).toHaveBeenCalledTimes(1);
    expect(await svc.clic(d, u, t, 'Googlebot/2.1')).toBe(u);
    expect(db.query).toHaveBeenCalledTimes(1);
    await expect(svc.clic(d, 'https://malo.example', t, 'Mozilla/5.0')).rejects.toThrow(/no es válido/);
    expect([esRobot(undefined), esRobot('Mozilla/5.0 (Linux; Android 14) Chrome/120')]).toEqual([true, false]);
  });
  it('lee los avisos de Resend y exige la firma de la dirección', async () => {
    const aviso = (type: string, extra = {}) => ({ type, created_at: '2026-12-24T23:00:00Z', data: { email_id: 'r1', to: ['Ana@Example.invalid'], subject: 'x', ...extra } });
    expect(leerAviso(aviso('email.delivered'))).toEqual({ resendId: 'r1', para: 'ana@example.invalid', estado: 'entregado', motivo: null });
    expect(leerAviso(aviso('email.bounced', { bounce: { type: 'Permanent', subType: 'NoEmail', message: 'm' } }))).toMatchObject({ estado: 'rebotado', motivo: 'La dirección no existe' });
    expect(leerAviso(aviso('email.bounced', { bounce: { type: 'Transient', subType: 'General', message: 'Mailbox  busy' } }))!.motivo).toBe('Mailbox busy');
    expect(leerAviso(aviso('email.bounced'))!.motivo).toBe('Rebotó');
    expect(leerAviso(aviso('email.complained'))!.estado).toBe('spam');
    expect(leerAviso(aviso('email.suppressed'))!.estado).toBe('bloqueado');
    expect([leerAviso(aviso('email.opened')), leerAviso(null), leerAviso({ type: 'email.bounced', data: {} })]).toEqual([null, null, null]);
    const t = new URL(urlAvisos('https://example.com', SECRETO)).searchParams.get('t');
    expect([avisoAutorizado(SECRETO, t), avisoAutorizado('otro', t), avisoAutorizado(SECRETO, undefined)]).toEqual([true, false, false]);
    const db = { query: vi.fn(async () => ({ rows: [] })) };
    const svc = new MailingService(db as any, {} as any, config as any);
    await expect(svc.aviso('x', aviso('email.bounced'))).rejects.toThrow();
    expect(db.query).not.toHaveBeenCalled();
  });
  it('usa la misma clave para el mismo grupo', () => {
    expect(claveGrupo('c', [1, 2])).toBe(claveGrupo('c', ['1', '2']));
    expect(claveGrupo('c', [1, 2])).not.toBe(claveGrupo('c', [1, 3]));
  });
});

describe('Mailing: envío por tandas', () => {
  function servicio(lote: ReturnType<typeof personas>, responder: (to: string[]) => { status: number; name?: string } | 'caida') {
    const estado = new Map(lote.map((p) => [p.id, 'enviando']));
    let campana = 'enviando';
    const db = {
      query: vi.fn(async (sql: string, v: any[] = []) => {
        if (sql.includes('SELECT id, asunto')) return { rows: [{ id: 'c1', asunto: 'Asunto', remitente: 'ARM Global', html: HTML, estado: campana }] };
        if (sql.includes("SET estado = 'enviado'")) v[0].forEach((id: string) => estado.set(id, 'enviado'));
        else if (sql.includes("SET estado = 'fallido'")) estado.set(v[0], 'fallido');
        else if (sql.includes("SET estado = 'pendiente'")) v[0].forEach((id: string) => estado.set(id, 'pendiente'));
        else if (sql.includes("SET estado = 'enviada'")) campana = 'enviada';
        else if (sql.includes("SET estado = 'detenida'")) campana = 'detenida';
        else if (sql.includes('AS en_curso')) {
          const n = (e: string) => [...estado.values()].filter((x) => x === e).length;
          return { rows: [{ enviados: n('enviado'), fallidos: n('fallido'), omitidos: 0, pendientes: n('pendiente'), en_curso: n('enviando'), total: lote.length }] };
        }
        return { rows: [], rowCount: 1 };
      }),
      transaction: async (fn: any) => fn({ query: async (sql: string) => ({ rows: sql.includes('SELECT estado') ? [{ estado: campana }] : sql.includes('LIMIT 100') ? lote : [] }) }),
    };
    const fetch = vi.fn(async (_url: string, o: any) => {
      const r = responder(JSON.parse(o.body).map((m: any) => m.to[0]));
      if (r === 'caida') throw new Error('timeout');
      return { ok: r.status === 200, status: r.status, json: async () => r.status === 200 ? { data: JSON.parse(o.body).map((_: any, i: number) => ({ id: `r${i}` })) } : { name: r.name } };
    });
    vi.stubGlobal('fetch', fetch);
    return { svc: new MailingService(db as any, new ResendMailerService(config as any), config as any), estado, fetch, campana: () => campana };
  }

  it('envía un correo por persona, con remitente y baja, y termina', async () => {
    const { svc, fetch } = servicio(personas(3), () => ({ status: 200 }));
    expect(await svc.tanda('c1')).toMatchObject({ estado: 'enviada', enviados: 3, fallidos: 0, pausa: null });
    const body = JSON.parse(fetch.mock.calls[0][1].body);
    expect(body).toHaveLength(3);
    expect(body[0]).toMatchObject({ from: 'ARM Global <avisos@example.invalid>', to: ['p1@example.invalid'], subject: 'Asunto' });
    expect(body[0].headers['List-Unsubscribe-Post']).toBe('List-Unsubscribe=One-Click');
  });
  it('aísla la dirección inválida y envía el resto', async () => {
    const { svc, estado } = servicio(personas(100), (to) => ({ status: to.includes('p42@example.invalid') ? 422 : 200 }));
    expect(await svc.tanda('c1')).toMatchObject({ estado: 'enviada', enviados: 99, fallidos: 1 });
    expect(estado.get('42')).toBe('fallido');
  });
  it('se detiene si el proveedor rechaza todo (problema del correo, no de las direcciones)', async () => {
    const { svc, campana, estado } = servicio(personas(100), () => ({ status: 422 }));
    await expect(svc.tanda('c1')).rejects.toThrow(/Se detuvo el envío/);
    expect(campana()).toBe('detenida');
    expect([...estado.values()].filter((e) => e === 'fallido').length).toBeLessThan(15);
  });
  it('pausa por límite de velocidad o cuota y deja a las personas pendientes', async () => {
    const a = servicio(personas(2), () => ({ status: 429, name: 'rate_limit_exceeded' }));
    expect(await a.svc.tanda('c1')).toMatchObject({ estado: 'enviando', pausa: 'espera' });
    expect([...a.estado.values()]).toEqual(['pendiente', 'pendiente']);
    const b = servicio(personas(2), () => ({ status: 429, name: 'daily_quota_exceeded' }));
    expect(await b.svc.tanda('c1')).toMatchObject({ pausa: 'cuota' });
  });
  it('si no hay respuesta, el lote queda reservado y no se marca como enviado ni fallido', async () => {
    const { svc, estado } = servicio(personas(2), () => 'caida');
    expect(await svc.tanda('c1')).toMatchObject({ estado: 'enviando', enviados: 0, fallidos: 0, pausa: 'espera' });
    expect([...estado.values()]).toEqual(['enviando', 'enviando']);
  });
  it('un problema de la cuenta de correo no marca personas con error', async () => {
    const { svc, estado } = servicio(personas(2), () => ({ status: 403 }));
    await expect(svc.tanda('c1')).rejects.toThrow(/rechazó el envío/);
    expect([...estado.values()]).toEqual(['pendiente', 'pendiente']);
  });
});
