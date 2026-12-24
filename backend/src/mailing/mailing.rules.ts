import { createHash, createHmac, timingSafeEqual } from 'crypto';

// Reglas puras del mailing: audiencia, armado de cada correo y enlace de baja.

/** De dónde viene cada contacto, por fuente. */
export const ORIGENES = {
  wix: ['contactos', 'eventos', 'formularios', 'oracion'],
  gp: ['participante', 'lider', 'coordinador'],
} as const;
export const SIN_PAIS = 'Sin país';
/** Resend acepta hasta 100 correos por llamada. */
export const POR_TANDA = 100;
/** El cuerpo JSON de la API admite 100 KB, y Gmail corta los correos de más de ~102 KB. */
export const MAX_HTML = 90_000;

export interface Audiencia { wix: string[]; gp: string[]; paises: string[] }
export interface Destinatario { id: number | string; email: string; nombre: string | null }

/** Condición SQL de la audiencia sobre `mailing_contactos m`. Sin países en `conPaises=false` (para contarlos). */
export function audienciaSql(a: Audiencia, conPaises = true): { where: string; values: unknown[] } {
  const where = `((m.fuente = 'wix' AND m.origen && $1::text[]) OR (m.fuente = 'gp' AND m.origen && $2::text[]))`;
  if (!conPaises) return { where, values: [a.wix, a.gp] };
  return { where: `${where} AND coalesce(m.pais, '${SIN_PAIS}') = ANY($3::text[])`, values: [a.wix, a.gp, a.paises] };
}

/** Motivo por el que el HTML no se puede enviar, o null si está bien. */
export function errorHtml(html: string): string | null {
  if (html.trim().length < 50) return 'Pega o sube el HTML del correo.';
  if (Buffer.byteLength(JSON.stringify(html)) > MAX_HTML) return 'El HTML es demasiado grande (máximo 90 KB; Gmail corta los correos más largos). Las imágenes deben ir como enlaces, no incrustadas.';
  if (/<script\b/i.test(html)) return 'El HTML tiene <script>: los correos no pueden llevar código.';
  if (/<form\b/i.test(html)) return 'El HTML tiene un formulario: los correos no pueden llevarlos. Usa un botón con enlace.';
  const sinPublicar = [...html.matchAll(/\s(?:src|background)\s*=\s*(["'])([\s\S]*?)\1/gi)].map((x) => x[2].trim()).filter((r) => r && !/^(https?:|\/\/|cid:|\{\{)/i.test(r));
  if (sinPublicar.length) return `Hay imágenes que nadie vería porque no están publicadas (${[...new Set(sinPublicar)].slice(0, 3).map((r) => (/^data:/i.test(r) ? 'incrustada' : r.slice(0, 60))).join(', ')}). Sube el ZIP con el HTML y sus imágenes.`;
  return null;
}

/** Dato que quedó sin completar en el diseño, como [PONER HORA]. Se permite en la prueba, no en el envío. */
export const datoPendiente = (html: string) => /\[(?:PONER|COMPLETAR|PENDIENTE)\b[^\]<>\n]{0,60}\]/i.exec(html)?.[0] ?? null;

const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const firma = (secreto: string, id: string) => createHmac('sha256', secreto).update(`mailing-baja:${id}`).digest('base64url').slice(0, 32);

/** Enlace de baja: identifica al destinatario por su número, sin exponer el correo en la dirección. */
export function enlacesBaja(origin: string, secreto: string, id: number | string) {
  const q = new URLSearchParams({ d: String(id), t: firma(secreto, String(id)) }).toString();
  return { pagina: `${origin}/mailing/baja?${q}`, unClic: `${origin}/api/v1/mailing-baja?${q}` };
}

export function bajaValida(secreto: string, id: unknown, token: unknown): boolean {
  if (typeof id !== 'string' || !/^\d{1,18}$/.test(id) || typeof token !== 'string') return false;
  const esperado = Buffer.from(firma(secreto, id)), dado = Buffer.from(token);
  return esperado.length === dado.length && timingSafeEqual(esperado, dado);
}

const firmaClic = (secreto: string, id: string, url: string) => createHmac('sha256', secreto).update(`mailing-clic:${id}:${url}`).digest('base64url').slice(0, 32);

/** Enlace que registra el clic y lleva a `url`. El destino va firmado: no sirve para redirigir a otra parte. */
export const enlaceClic = (origin: string, secreto: string, id: number | string, url: string) =>
  `${origin}/api/v1/mailing-clic?${new URLSearchParams({ d: String(id), u: url, t: firmaClic(secreto, String(id), url) })}`;

export function clicValido(secreto: string, id: unknown, url: unknown, token: unknown): boolean {
  if (typeof id !== 'string' || !/^\d{1,18}$/.test(id) || typeof url !== 'string' || !/^https?:\/\//i.test(url) || typeof token !== 'string') return false;
  const esperado = Buffer.from(firmaClic(secreto, id, url)), dado = Buffer.from(token);
  return esperado.length === dado.length && timingSafeEqual(esperado, dado);
}
/** Revisores automáticos que abren los enlaces antes que la persona. No los cubre a todos. */
export const esRobot = (agente: unknown) => typeof agente !== 'string' || !agente || /bot\b|crawl|spider|preview|scan|proofpoint|barracuda|mimecast|curl|wget|python|headless/i.test(agente);

const leerHref = (s: string) => s.trim().replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');

/** Correo final de una persona: reemplaza {{nombre}} y {{email}}, registra los clics y agrega el pie y las cabeceras de baja. */
export function armarCorreo(html: string, d: Destinatario, origin: string, secreto: string) {
  const { pagina, unClic } = enlacesBaja(origin, secreto, d.id);
  const nombre = escapeHtml(d.nombre?.trim() || 'familia ARM');
  const cuerpo = html.replace(/\{\{\s*nombre\s*\}\}/gi, () => nombre).replace(/\{\{\s*email\s*\}\}/gi, () => escapeHtml(d.email))
    .replace(/(<a\b[^>]*?\shref\s*=\s*)(["'])(\s*https?:\/\/[\s\S]*?)\2/gi, (_t, antes, q, href) => `${antes}${q}${escapeHtml(enlaceClic(origin, secreto, d.id, leerHref(href)))}${q}`);
  const pie = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" style="padding:16px 20px 24px;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:18px;color:#6f6a65;">Recibes este correo porque participaste en actividades de ARM Global.<br><a href="${escapeHtml(pagina)}" style="color:#6f6a65;text-decoration:underline;">No quiero recibir más correos como este</a></td></tr></table>`;
  const fin = cuerpo.toLowerCase().lastIndexOf('</body>');
  return {
    to: d.email,
    html: fin === -1 ? cuerpo + pie : cuerpo.slice(0, fin) + pie + cuerpo.slice(fin),
    headers: { 'List-Unsubscribe': `<${unClic}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' },
  };
}

const firmaAvisos = (secreto: string) => createHmac('sha256', secreto).update('mailing-avisos').digest('base64url').slice(0, 40);
/** Dirección privada que se registra en Resend (Webhooks) para recibir entregas y rebotes. */
export const urlAvisos = (origin: string, secreto: string) => `${origin}/api/v1/mailing-avisos?t=${firmaAvisos(secreto)}`;
export function avisoAutorizado(secreto: string, token: unknown): boolean {
  if (typeof token !== 'string') return false;
  const esperado = Buffer.from(firmaAvisos(secreto)), dado = Buffer.from(token);
  return esperado.length === dado.length && timingSafeEqual(esperado, dado);
}

export type Entrega = { resendId: string; para: string; estado: 'demorado' | 'entregado' | 'bloqueado' | 'rebotado' | 'spam'; motivo: string | null };
const MOTIVOS: Record<string, string> = { NoEmail: 'La dirección no existe', MailboxFull: 'Casilla llena', MessageTooLarge: 'Correo demasiado pesado', ContentRejected: 'El servidor rechazó el contenido' };

/** Traduce un aviso de Resend. Null si no trata sobre la entrega de un correo. */
export function leerAviso(aviso: any): Entrega | null {
  const d = aviso?.data, resendId = d?.email_id;
  if (typeof resendId !== 'string' || !resendId || resendId.length > 100) return null;
  const para = String(Array.isArray(d.to) ? d.to[0] ?? '' : '').trim().toLowerCase();
  const base = { resendId, para, motivo: null };
  const texto = (v: unknown) => (typeof v === 'string' && v.trim() ? v.replace(/\s+/g, ' ').trim().slice(0, 300) : null);
  switch (aviso.type) {
    case 'email.delivered': return { ...base, estado: 'entregado' };
    case 'email.delivery_delayed': return { ...base, estado: 'demorado' };
    case 'email.complained': return { ...base, estado: 'spam', motivo: 'Lo marcó como spam' };
    case 'email.bounced': return { ...base, estado: 'rebotado', motivo: MOTIVOS[d.bounce?.subType] ?? texto(d.bounce?.message) ?? 'Rebotó' };
    case 'email.suppressed': return { ...base, estado: 'bloqueado', motivo: 'Resend no lo envió: ya había rebotado o reclamado antes' };
    case 'email.failed': return { ...base, estado: 'bloqueado', motivo: texto(d.failed?.reason) ?? 'Resend no pudo enviarlo' };
    default: return null;
  }
}

/** Clave de idempotencia de un grupo: mismas personas, misma clave; un reintento no llega dos veces. */
export const claveGrupo = (campanaId: string, ids: (number | string)[]) =>
  `mailing/${campanaId}/${createHash('sha256').update(ids.join(',')).digest('hex').slice(0, 32)}`;
