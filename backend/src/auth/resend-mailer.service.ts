import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

/** Remitente del evento: solo direcciones del mismo dominio que el remitente configurado. */
export function senderFor(configuredFrom: string, name?: string, email?: string) {
  const domain = /@([^>\s]+)>?\s*$/.exec(configuredFrom)?.[1]?.toLowerCase();
  const cleanName = (name ?? '').replace(/[<>"\r\n]/g, '').trim().slice(0, 80);
  const cleanEmail = (email ?? '').trim().toLowerCase();
  const validEmail = /^[a-z0-9._%+-]+@[a-z0-9.-]+$/.test(cleanEmail) && !!domain && cleanEmail.endsWith(`@${domain}`);
  if (validEmail) return { from: cleanName ? `${cleanName} <${cleanEmail}>` : cleanEmail, replyTo: cleanEmail };
  if (cleanName) {
    const address = /<([^>]+)>/.exec(configuredFrom)?.[1] ?? configuredFrom.trim();
    return { from: `${cleanName} <${address}>`, replyTo: undefined };
  }
  return { from: undefined, replyTo: undefined };
}

/** Correo de un mailing: uno por persona, con sus cabeceras para darse de baja. */
export interface CampaignMail { to: string; subject: string; html: string; headers: Record<string, string> }
/** `unknown`: no hubo respuesta clara; hay que reintentar con la misma clave de idempotencia. */
export type CampaignResult = { status: 'sent'; ids: string[] } | { status: 'rejected' | 'rate_limit' | 'quota' | 'unknown' | 'refused' };

@Injectable()
export class ResendMailerService {
  constructor(private config: ConfigService) {}

  settings() {
    const key = this.config.get<string>('RESEND_API_KEY');
    const from = this.config.get<string>('RESEND_FROM_EMAIL');
    let origin: URL;
    try {
      origin = new URL(this.config.get<string>('FRONTEND_URL') ?? '');
      if (origin.protocol !== 'https:' || origin.username || origin.password || origin.pathname !== '/' || origin.search || origin.hash) throw new Error();
    } catch {
      throw new ServiceUnavailableException('La recuperación no está disponible por el momento. Inténtalo más tarde.');
    }
    if (!key || !from || !from.includes('@') || /[\r\n]/.test(from)) {
      throw new ServiceUnavailableException('La recuperación no está disponible por el momento. Inténtalo más tarde.');
    }
    return { key, from, origin: origin.origin };
  }

  async sendPasswordReset(to: string, token: string, requestId: string) {
    const { key, from, origin } = this.settings();
    // Fragment is never sent to the web server or included in referrer headers.
    const link = `${origin}/auth/reset-password#token=${token}`;
    const safeLink = link.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST', signal: AbortSignal.timeout(10000),
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', 'Idempotency-Key': `password-reset/${requestId}` },
      body: JSON.stringify({
        from, to: [to], subject: 'Recupera tu acceso a Ecosistema ARM',
        text: `Hola,\n\nRecibimos una solicitud para cambiar tu contraseña de Ecosistema ARM.\n\nAbre este enlace para elegir una nueva: ${link}\n\nEl enlace vence en 15 minutos y solo puede usarse una vez. Si no lo solicitaste, puedes ignorar este correo; tu contraseña no cambiará.\n\nARM Global`,
        html: `<div style="background:#f5f5f2;padding:32px 16px;font-family:Arial,sans-serif;color:#182421"><div style="max-width:480px;margin:auto;background:white;border:1px solid #e3e6e2;border-radius:20px;padding:32px"><p style="font-size:24px;letter-spacing:-1px"><strong>arm global</strong></p><p style="color:#52655b;font-size:12px;letter-spacing:2px">ECOSISTEMA ARM</p><h1 style="font-size:26px;line-height:1.2">Volvamos a conectar.</h1><p style="line-height:1.7">Recibimos una solicitud para restablecer tu contraseña. Elige una nueva para volver a tu comunidad.</p><p style="margin:28px 0"><a href="${safeLink}" style="background:#173e32;color:white;padding:15px 22px;border-radius:10px;text-decoration:none;display:inline-block">Crear nueva contraseña</a></p><p style="font-size:14px;line-height:1.7;color:#52655b">Este enlace vence en <strong>15 minutos</strong> y solo puede usarse una vez. Si no lo solicitaste, ignora este correo. Tu contraseña no cambiará.</p><p style="font-size:12px;line-height:1.7;color:#52655b">Si el botón no funciona, copia este enlace en tu navegador:<br><a href="${safeLink}" style="color:#173e32;word-break:break-all">${safeLink}</a></p></div></div>`,
      }),
    });
    // Never include the provider body, recipient, link or API key in errors/logs.
    if (!response.ok) throw new Error(`Resend HTTP ${response.status}`);
    const data = await response.json() as { id?: string };
    if (!data.id) throw new Error('Resend did not acknowledge the email');
  }

  /** Correo con HTML propio (reportes). No registra destinatarios ni contenido en los errores. */
  async sendHtml(mail: { to: string[]; subject: string; html: string; text: string; idempotencyKey: string; sender?: { name?: string; email?: string }; attachments?: { filename: string; content: string; content_id?: string }[] }) {
    const key = this.config.get<string>('RESEND_API_KEY');
    const from = this.config.get<string>('RESEND_FROM_EMAIL');
    if (!key || !from || !from.includes('@') || /[\r\n]/.test(from)) {
      throw new ServiceUnavailableException('El envío de correos no está configurado. Avisa al administrador del sistema.');
    }
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST', signal: AbortSignal.timeout(15000),
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', 'Idempotency-Key': mail.idempotencyKey },
      // Un evento puede enviar con su propio nombre y buzón (mismo dominio verificado); las respuestas van a ese buzón.
      body: JSON.stringify((() => { const s = senderFor(from, mail.sender?.name, mail.sender?.email); return { from: s.from ?? from, to: mail.to, subject: mail.subject, html: mail.html, text: mail.text, ...(s.replyTo ? { reply_to: s.replyTo } : {}), ...(mail.attachments?.length ? { attachments: mail.attachments } : {}) }; })()),
    });
    if (!response.ok) throw new ServiceUnavailableException(`No se pudo enviar el correo (código ${response.status}). Inténtalo de nuevo.`);
    const data = await response.json() as { id?: string };
    if (!data.id) throw new ServiceUnavailableException('El proveedor de correo no confirmó el envío.');
    return { id: data.id };
  }

  /**
   * Envía hasta 100 correos por llamada (lote de Resend). Devuelve cuántos se aceptaron.
   * Sin adjuntos; el remitente puede ser el del evento (mismo dominio verificado).
   */
  async sendBatch(mails: { to: string; subject: string; html: string; text: string }[], options: { idempotencyKey: string; sender?: { name?: string; email?: string } }) {
    const key = this.config.get<string>('RESEND_API_KEY');
    const from = this.config.get<string>('RESEND_FROM_EMAIL');
    if (!key || !from || !from.includes('@') || /[\r\n]/.test(from)) throw new ServiceUnavailableException('El envío de correos no está configurado. Avisa al administrador del sistema.');
    const s = senderFor(from, options.sender?.name, options.sender?.email);
    let sent = 0;
    for (let i = 0; i < mails.length; i += 100) {
      const chunk = mails.slice(i, i + 100).map((m) => ({ from: s.from ?? from, to: [m.to], subject: m.subject, html: m.html, text: m.text, ...(s.replyTo ? { reply_to: s.replyTo } : {}) }));
      const response = await fetch('https://api.resend.com/emails/batch', {
        method: 'POST', signal: AbortSignal.timeout(20000),
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', 'Idempotency-Key': `${options.idempotencyKey}/${i / 100}` },
        body: JSON.stringify(chunk),
      });
      if (!response.ok) break;
      const data = await response.json().catch(() => ({})) as { data?: unknown[] };
      sent += Array.isArray(data.data) ? data.data.length : chunk.length;
      if (i + 100 < mails.length) await new Promise((r) => setTimeout(r, 250));
    }
    return { sent, failed: mails.length - sent };
  }

  /** Un lote de mailing (hasta 100). Distingue el tipo de falla para que quien llama reintente sin duplicar. */
  async sendCampaignBatch(mails: CampaignMail[], options: { idempotencyKey: string; senderName: string }): Promise<CampaignResult> {
    const key = this.config.get<string>('RESEND_API_KEY');
    const from = this.config.get<string>('RESEND_FROM_EMAIL');
    if (!key || !from || !from.includes('@') || /[\r\n]/.test(from)) throw new ServiceUnavailableException('El envío de correos no está configurado. Avisa al administrador del sistema.');
    const sender = senderFor(from, options.senderName).from ?? from;
    let response: Response;
    try {
      response = await fetch('https://api.resend.com/emails/batch', {
        method: 'POST', signal: AbortSignal.timeout(25000),
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', 'Idempotency-Key': options.idempotencyKey },
        body: JSON.stringify(mails.map((m) => ({ from: sender, to: [m.to], subject: m.subject, html: m.html, headers: m.headers }))),
      });
    } catch { return { status: 'unknown' }; }
    const data = await response.json().catch(() => null) as { data?: { id?: string }[]; name?: string } | null;
    if (response.ok) return { status: 'sent', ids: (data?.data ?? []).map((d) => String(d?.id ?? '')) };
    if (response.status === 429) return { status: /quota/.test(String(data?.name)) ? 'quota' : 'rate_limit' };
    if (response.status === 400 || response.status === 422) return { status: 'rejected' };
    if (response.status === 409 || response.status >= 500) return { status: 'unknown' };
    return { status: 'refused' };
  }
}
