// Carrito de la inscripción: cantidades por entrada, asistentes y total con descuento.
// Es una vista previa; el servidor recalcula todo al confirmar.
import { EventQuestion, PublicEvent, TicketType } from './event-types';

export type AppliedCode = { code: string; kind: 'percent' | 'amount'; value: number; ticketTypeIds: string[]; unlockedTickets: TicketType[] };
export type Attendee = { self: boolean; firstName: string; lastName: string; age: string; answers: Record<string, string | boolean> };
/** Sin tipos de entrada (evento gratuito simple) se usa una entrada implícita con esta clave. */
export const FREE_KEY = '_';

/** Entradas que puede elegir el público: las visibles más las que desbloqueó el código. */
export function choosable(event: PublicEvent, code: AppliedCode | null): TicketType[] {
  const unlocked = (code?.unlockedTickets ?? []).filter((t) => !event.ticketTypes.some((v) => v.id === t.id));
  const list = [...event.ticketTypes, ...unlocked];
  return list.length ? list : [{ id: FREE_KEY, name: event.details.pricing === 'paid' ? 'Entrada' : 'Entrada gratuita', price: 0, currency: 'CLP', maxPerOrder: 10, remaining: null, sale: 'on' }];
}

/** Máximo elegible de una entrada: el menor entre el máximo por compra, sus cupos y los del evento. */
export function maxFor(t: TicketType, eventLeft: number | null | undefined) {
  if (t.soldOut || (t.sale && t.sale !== 'on')) return 0;
  return Math.max(0, Math.min(t.maxPerOrder ?? 10, t.remaining ?? Infinity, eventLeft ?? Infinity, 10));
}

/** Una plaza por entrada elegida, en el orden de la lista. */
export function slots(tickets: TicketType[], qty: Record<string, number>) {
  return tickets.flatMap((t) => Array.from({ length: qty[t.id ?? ''] ?? 0 }, () => t));
}

export function codeCovers(code: AppliedCode | null, ticketId: string | undefined) {
  if (!code || !ticketId || ticketId === FREE_KEY) return !!code && !code.ticketTypeIds.length;
  return !code.ticketTypeIds.length || code.ticketTypeIds.includes(ticketId);
}

/** Igual que el servidor: descuento por entrada, redondeado al peso y nunca mayor que el precio. */
export function totals(tickets: TicketType[], qty: Record<string, number>, code: AppliedCode | null) {
  const lines = tickets.filter((t) => (qty[t.id ?? ''] ?? 0) > 0).map((t) => {
    const n = qty[t.id ?? ''];
    const each = codeCovers(code, t.id) && t.price > 0 ? Math.min(t.price, code!.kind === 'percent' ? Math.round((t.price * code!.value) / 100) : code!.value) : 0;
    return { ticket: t, n, subtotal: t.price * n, discount: each * n };
  });
  const subtotal = lines.reduce((s, l) => s + l.subtotal, 0);
  const discount = lines.reduce((s, l) => s + l.discount, 0);
  return { lines, count: lines.reduce((s, l) => s + l.n, 0), subtotal, discount, total: subtotal - discount };
}

/** Cantidades iniciales: si hay una sola entrada disponible, una unidad elegida. */
export function initialQty(tickets: TicketType[], eventLeft: number | null | undefined) {
  const open = tickets.filter((t) => maxFor(t, eventLeft) > 0);
  return open.length === 1 ? { [open[0].id ?? FREE_KEY]: 1 } : {};
}

/** Las respuestas obligatorias que faltan en una plaza (para avisar antes de enviar). */
/** Una pregunta condicional se muestra solo si la que la controla tiene ese valor. */
export function questionVisible(q: Pick<EventQuestion, 'showIf'>, answers: Record<string, string | boolean>) {
  return !q.showIf || answers[q.showIf.questionId] === q.showIf.equals;
}
export const visibleQuestions = (questions: EventQuestion[] | undefined, answers: Record<string, string | boolean>) => (questions ?? []).filter((q) => questionVisible(q, answers));

/** RUT chileno con dígito verificador válido («12.345.678-5»); null si no lo es. */
export function formatRut(value: string) {
  const clean = String(value ?? '').replace(/[.\s-]/g, '').toUpperCase();
  if (!/^\d{7,8}[0-9K]$/.test(clean)) return null;
  const body = clean.slice(0, -1), dv = clean.slice(-1);
  let sum = 0, mul = 2;
  for (let i = body.length - 1; i >= 0; i--) { sum += Number(body[i]) * mul; mul = mul === 7 ? 2 : mul + 1; }
  const expected = 11 - (sum % 11); const ok = expected === 11 ? '0' : expected === 10 ? 'K' : String(expected);
  return ok === dv ? `${body.replace(/\B(?=(\d{3})+(?!\d))/g, '.')}-${dv}` : null;
}
/** RUT (validado) o pasaporte (con letras). */
export function rutOrPassport(value: string) {
  const v = String(value ?? '').trim();
  if (/^[\d.\s]+-?\s*[\dkK]$/.test(v)) return formatRut(v);
  const p = v.replace(/[\s-]/g, '').toUpperCase();
  return /^(?=.*[A-Z])[A-Z0-9]{5,20}$/.test(p) ? p : null;
}
/** Edad cumplida en una fecha a partir de «AAAA-MM-DD». */
export function ageAt(birthdate: string, on: string | Date) {
  const [y, m, d] = birthdate.split('-').map(Number); const t = new Date(on);
  let age = t.getUTCFullYear() - y;
  if (t.getUTCMonth() + 1 < m || (t.getUTCMonth() + 1 === m && t.getUTCDate() < d)) age--;
  return age;
}

/** Primera respuesta que falta o no es válida (solo entre las preguntas visibles), con el motivo. */
export function answerProblem(questions: EventQuestion[] | undefined, a: Attendee): { label: string; reason: 'missing' | 'invalid' } | undefined {
  for (const q of visibleQuestions(questions, a.answers)) {
    const v = a.answers[q.id];
    if (q.type === 'yesno') { if (q.required && v !== true) return { label: q.label, reason: 'missing' }; continue; }
    const text = String(v ?? '').trim();
    if (!text) { if (q.required) return { label: q.label, reason: 'missing' }; continue; }
    if (q.type === 'rut' && !rutOrPassport(text)) return { label: q.label, reason: 'invalid' };
    if (q.type === 'phone' && !/^\+?[0-9 ()-]{7,25}$/.test(text)) return { label: q.label, reason: 'invalid' };
    if (q.type === 'birthdate' && !(/^\d{4}-\d{2}-\d{2}$/.test(text) && Date.parse(text) <= Date.now() && Number(text.slice(0, 4)) >= 1900)) return { label: q.label, reason: 'invalid' };
  }
  return undefined;
}
export function missingAnswer(questions: EventQuestion[] | undefined, a: Attendee) {
  const p = answerProblem(questions, a);
  return p ? (questions ?? []).find((q) => q.label === p.label) : undefined;
}
/** Solo las respuestas de preguntas visibles se envían (una condicional que no aplica no viaja). */
export function answersToSend(questions: EventQuestion[] | undefined, answers: Record<string, string | boolean>) {
  return Object.fromEntries(visibleQuestions(questions, answers).filter((q) => answers[q.id] !== undefined).map((q) => [q.id, answers[q.id]]));
}

export function describeCode(code: AppliedCode, tickets: TicketType[], money: (n: number) => string) {
  const names = code.ticketTypeIds.map((id) => tickets.find((t) => t.id === id)?.name).filter(Boolean);
  const off = code.value === 0 ? '' : code.kind === 'percent' ? `${code.value} % de descuento` : `${money(code.value)} de descuento por entrada`;
  const unlocked = code.unlockedTickets.length ? `desbloquea ${code.unlockedTickets.map((t) => `«${t.name}»`).join(', ')}` : '';
  return [off && (names.length ? `${off} en ${names.join(', ')}` : off), unlocked].filter(Boolean).join(' y ') || 'Código aplicado';
}
