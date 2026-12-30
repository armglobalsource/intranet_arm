// Saludo de cumpleaños de los Pastores Principales. Es una carta, no un aviso: sin botones
// ni enlaces. Tablas y estilos en línea para que se vea igual en Gmail, Outlook y el teléfono.
import { esc } from '../event-management/event-email';

export interface BirthdayEmailData {
  firstName: string;
  /** Origen público del ecosistema: desde ahí se cargan la portada y el logo. */
  origin: string;
  /** Quienes firman; por defecto, los Pastores Principales. */
  pastors?: string;
}

// Voz de armglobal.org: cercana y amigable («tal como eres», «esta casa», «mucho más»), sin tono solemne.
const PASTORS = 'Patricio y Patricia';
const OPENING = 'Hoy celebramos tu vida, y no queríamos dejar pasar el día sin saludarte.';
const PARAGRAPHS = [
  'Gracias por ser parte de esta casa tal como eres. Tu historia, tu alegría y tu forma de estar para los demás le dan color a nuestra familia.',
  'Damos gracias a Dios por tu vida y nos hace felices caminar contigo. Que este nuevo año venga con sueños cumplidos, buenos amigos y muchos momentos para disfrutar.',
  'Pásalo increíble hoy. ¡Te queremos mucho!',
];
const HIGHLIGHT = 'Lo que viene para ti es mucho más.';

export function renderBirthdayEmail(d: BirthdayEmailData) {
  const name = d.firstName.replace(/\s+/g, ' ').trim();
  const signature = d.pastors?.trim() || PASTORS;
  const role = 'Pastores Principales · ARM Global';
  const subject = `${name}, ¡hoy celebramos tu vida! 🎈`;
  const paragraph = (text: string) => `<p style="margin:0 0 18px;font-size:17px;line-height:1.7;color:#31302e">${text}</p>`;

  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(subject)}</title></head>
<body style="margin:0;padding:0;background:#f6f1ec">
<div style="display:none;max-height:0;overflow:hidden">Un saludo de ${esc(signature)}, y de toda la familia ARM Global.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f6f1ec"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#ffffff;border-radius:18px;overflow:hidden;font-family:Outfit,'Segoe UI',Arial,sans-serif;color:#31302e">
  <tr><td style="background:#96523f;padding:0">
    <img src="${esc(d.origin)}/correo-cumpleanos.png" alt="" width="600" style="display:block;width:100%;max-width:600px;height:auto;border:0">
  </td></tr>
  <tr><td style="background:#96523f;padding:4px 36px 38px;text-align:center">
    <h1 style="margin:0;font-size:36px;line-height:1.15;font-weight:800;color:#fff9f4">¡Feliz cumpleaños, ${esc(name)}!</h1>
  </td></tr>
  <tr><td style="padding:38px 36px 4px">
    <p style="margin:0 0 18px;font-size:21px;line-height:1.45;font-weight:600;color:#1d1d1b">${OPENING}</p>
    ${PARAGRAPHS.map(paragraph).join('\n    ')}
  </td></tr>
  <tr><td style="padding:10px 36px 0">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fff9f4;border-radius:14px"><tr><td style="padding:24px 26px;text-align:center">
      <p style="margin:0;font-size:24px;line-height:1.3;font-weight:700;color:#96523f">${HIGHLIGHT.replace('mucho más', '<span style="white-space:nowrap">mucho más</span>')}</p>
    </td></tr></table>
  </td></tr>
  <tr><td style="padding:30px 36px 6px">
    <p style="margin:0;font-size:17px;line-height:1.6;color:#31302e">Un abrazo grande,</p>
    <p style="margin:6px 0 0;font-size:22px;line-height:1.3;font-weight:700;color:#1d1d1b">${esc(signature)}</p>
    <p style="margin:2px 0 0;font-size:15px;color:#656260">${role}</p>
  </td></tr>
  <tr><td style="padding:26px 36px 28px">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid #ece5dd"><tr><td style="padding-top:12px;text-align:center">
      <img src="${esc(d.origin)}/logo_negro.png" alt="ARM Global" width="110" style="display:inline-block;width:110px;height:auto;border:0">
      <p style="margin:0;font-size:12px;line-height:1.6;color:#656260">Recibes este saludo porque registraste tu fecha de nacimiento en Ecosistema ARM.</p>
    </td></tr></table>
  </td></tr>
</table>
</td></tr></table>
</body></html>`;

  const text = [
    `¡Feliz cumpleaños, ${name}!`, OPENING, ...PARAGRAPHS, HIGHLIGHT,
    `Un abrazo grande,\n${signature}\n${role}`,
  ].join('\n\n');

  return { subject, html, text };
}
