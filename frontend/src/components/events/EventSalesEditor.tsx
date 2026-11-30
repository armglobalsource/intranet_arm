'use client';
// Editor de venta: tipos de entrada con sus reglas (cupo, máximo por compra, fechas, ocultas)
// y preguntas que responde cada asistente al inscribirse.
import { ReactNode, useId } from 'react';
import { ChevronDown, ChevronUp, ClipboardCheck, EyeOff, Plus, Trash2 } from 'lucide-react';
import { EventQuestion, TicketType } from './event-types';
import s from './events.module.css';
import x from './event-editor.module.css';
import v from './event-sales.module.css';

export function localDate(value: string | null | undefined) { if (!value) return ''; const date = new Date(value); return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16); }
export function isoDate(value: string) { return value ? new Date(value).toISOString() : ''; }

function Input({ label, hint, wide, children }: { label: string; hint?: string; wide?: boolean; children: (id: string, describedBy?: string) => ReactNode }) {
  const id = useId();
  return (
    <div className={`${s.field} ${wide ? s.wide : ''}`}>
      <label htmlFor={id}>{label}</label>
      {children(id, hint ? `${id}-hint` : undefined)}
      {hint && <small id={`${id}-hint`}>{hint}</small>}
    </div>
  );
}

const newTicket = (paid: boolean): TicketType => ({ name: paid ? 'Entrada general' : 'Entrada', price: 0, currency: 'CLP', description: '', capacity: null, salesStart: null, salesEnd: null, hidden: false, maxPerOrder: 10 });

export function TicketsEditor({ tickets, paid, onChange }: { tickets: TicketType[]; paid: boolean; onChange: (next: TicketType[]) => void }) {
  const set = (i: number, patch: Partial<TicketType>) => onChange(tickets.map((t, j) => (i === j ? { ...t, ...patch } : t)));
  const move = (i: number, d: -1 | 1) => { const next = [...tickets]; [next[i], next[i + d]] = [next[i + d], next[i]]; onChange(next); };
  return (
    <div className={s.wide}>
      <span className={x.miniLabel}>Tipos de entrada</span>
      <p className={x.help}>{paid
        ? 'Por ejemplo: General, Niños (sin costo) o Preventa. Cada persona elige cuántas quiere de cada una.'
        : 'Opcional. Sin tipos, cada persona elige cuántas entradas gratuitas quiere (hasta 10). Úsalos para separar cupos, como Adultos y Niños.'}</p>
      {tickets.map((t, i) => (
        <fieldset key={t.id ?? `new-${i}`} className={v.ticket} aria-label={`Entrada ${t.name || i + 1}`}>
          <div className={v.ticketHead}>
            <strong>{t.name || `Entrada ${i + 1}`}{t.hidden && <span className={v.pill}><EyeOff size={12} aria-hidden="true" />Oculta</span>}</strong>
            <span className={v.ticketTools}>
              <button type="button" className={v.icon} disabled={i === 0} onClick={() => move(i, -1)} aria-label={`Subir ${t.name}`}><ChevronUp size={16} /></button>
              <button type="button" className={v.icon} disabled={i === tickets.length - 1} onClick={() => move(i, 1)} aria-label={`Bajar ${t.name}`}><ChevronDown size={16} /></button>
              <button type="button" className={v.icon} onClick={() => onChange(tickets.filter((_, j) => j !== i))} aria-label={`Quitar entrada ${t.name || i + 1}`}><Trash2 size={16} /></button>
            </span>
          </div>
          <div className={v.grid}>
            <Input label="Nombre">{(id) => <input id={id} value={t.name} maxLength={80} onChange={(e) => set(i, { name: e.target.value })} />}</Input>
            {paid
              ? <Input label="Valor (CLP)" hint="0 para una entrada sin costo.">{(id, d) => <input id={id} aria-describedby={d} type="number" min={0} step={1} max={999999999} value={t.price} onChange={(e) => set(i, { price: Number(e.target.value), currency: 'CLP' })} />}</Input>
              : <div className={s.field}><span className={v.free}>Gratuita</span></div>}
            <Input label="Descripción" hint="Qué incluye o para quién es. Opcional." wide>{(id, d) => <input id={id} aria-describedby={d} value={t.description ?? ''} maxLength={300} onChange={(e) => set(i, { description: e.target.value })} />}</Input>
            <Input label="Cupos de esta entrada" hint="Vacío: usa el cupo total del evento.">{(id, d) => <input id={id} aria-describedby={d} type="number" min={1} max={1000000} value={t.capacity ?? ''} onChange={(e) => set(i, { capacity: e.target.value ? Number(e.target.value) : null })} />}</Input>
            <Input label="Máximo por compra">{(id) => <select id={id} value={t.maxPerOrder ?? 10} onChange={(e) => set(i, { maxPerOrder: Number(e.target.value) })}>{Array.from({ length: 10 }, (_, n) => <option key={n + 1} value={n + 1}>{n + 1}</option>)}</select>}</Input>
            <Input label="A la venta desde" hint="Vacío: desde que abren las inscripciones.">{(id, d) => <input id={id} aria-describedby={d} type="datetime-local" value={localDate(t.salesStart)} onChange={(e) => set(i, { salesStart: isoDate(e.target.value) || null })} />}</Input>
            <Input label="A la venta hasta" hint="Útil para preventas.">{(id, d) => <input id={id} aria-describedby={d} type="datetime-local" value={localDate(t.salesEnd)} onChange={(e) => set(i, { salesEnd: isoDate(e.target.value) || null })} />}</Input>
            <label className={`${s.check} ${s.wide}`}><input type="checkbox" checked={!!t.hidden} onChange={(e) => set(i, { hidden: e.target.checked })} />Entrada oculta: solo aparece con un código (por ejemplo, para el equipo de servicio)</label>
          </div>
        </fieldset>
      ))}
      <button type="button" className={s.button} disabled={tickets.length >= 20} onClick={() => onChange([...tickets, newTicket(paid)])}><Plus size={16} />Agregar tipo de entrada</button>
    </div>
  );
}

const TYPES: { value: EventQuestion['type']; label: string }[] = [
  { value: 'text', label: 'Respuesta escrita' },
  { value: 'select', label: 'Elegir una opción' },
  { value: 'yesno', label: 'Declaración o casilla para marcar' },
  { value: 'rut', label: 'RUT o pasaporte (valida el RUT)' },
  { value: 'birthdate', label: 'Fecha de nacimiento (calcula la edad)' },
  { value: 'phone', label: 'Teléfono' },
];
const newId = () => Math.random().toString(36).slice(2, 10).padEnd(6, '0');

/** Datos y declaración que se piden en los retiros (mismo formulario que se usaba en Wix). */
export function retreatQuestions(eventTitle: string, paid: boolean): EventQuestion[] {
  const allergy = newId();
  const name = eventTitle.trim() || 'este evento';
  return [
    { id: newId(), label: 'RUT o pasaporte', type: 'rut', required: true },
    { id: newId(), label: 'Fecha de nacimiento', type: 'birthdate', required: true },
    { id: newId(), label: 'Contacto de emergencia (nombre, teléfono y parentesco)', type: 'text', required: true },
    { id: allergy, label: '¿Tienes alguna alergia, condición médica, medicamento permanente o restricción alimentaria que debamos conocer?', type: 'select', options: ['No', 'Sí'], required: true },
    { id: newId(), label: 'Descríbela(s) brevemente', type: 'text', required: true, showIf: { questionId: allergy, equals: 'Sí' } },
    { id: newId(), label: `Declaro que toda la información entregada es verdadera y completa; acepto participar voluntariamente en ${name}${paid ? ' y entiendo que mi inscripción se confirma solo con el pago' : ''}.`, type: 'yesno', required: true },
  ];
}

export function QuestionsEditor({ questions, onChange, eventTitle = '', paid = false }: { questions: EventQuestion[]; onChange: (next: EventQuestion[]) => void; eventTitle?: string; paid?: boolean }) {
  const set = (i: number, patch: Partial<EventQuestion>) => onChange(questions.map((q, j) => (i === j ? { ...q, ...patch } : q)));
  // Al quitar o cambiar una pregunta, las condicionales que dependían de ella dejan de depender.
  const remove = (i: number) => { const gone = questions[i].id; onChange(questions.filter((_, j) => j !== i).map((q) => (q.showIf?.questionId === gone ? { ...q, showIf: null } : q))); };
  const hasTemplate = questions.some((q) => q.type === 'rut') && questions.some((q) => q.type === 'birthdate');
  const addTemplate = () => {
    const extra = retreatQuestions(eventTitle, paid).filter((t) => !(t.type === 'birthdate' && questions.some((q) => q.type === 'birthdate')));
    onChange([...questions, ...extra].slice(0, 15));
  };
  return (
    <div className={s.wide}>
      {!questions.length && <p className={x.help}>Sin preguntas, solo se pide nombre y apellido de cada asistente.</p>}
      {!hasTemplate && questions.length <= 9 && (
        <div className={v.template}>
          <div><b>Plantilla de retiro</b><span>RUT o pasaporte, fecha de nacimiento, contacto de emergencia, alergias (con detalle si responde «Sí») y la declaración de veracidad{paid ? ' y pago' : ''}.</span></div>
          <button type="button" className={s.button} onClick={addTemplate}><ClipboardCheck size={16} aria-hidden="true" />Usar plantilla de retiro</button>
        </div>
      )}
      {questions.map((q, i) => (
        <fieldset key={q.id} className={v.ticket} aria-label={`Pregunta ${i + 1}`}>
          <div className={v.ticketHead}>
            <strong>Pregunta {i + 1}</strong>
            <button type="button" className={v.icon} onClick={() => remove(i)} aria-label={`Quitar pregunta ${i + 1}`}><Trash2 size={16} /></button>
          </div>
          <div className={v.grid}>
            <Input label={q.type === 'yesno' ? 'Texto de la declaración' : 'Pregunta'} wide hint={q.type === 'yesno' ? 'La persona marca la casilla para aceptarla. Hasta 500 caracteres.' : undefined}>{(id, d) => q.type === 'yesno'
              ? <textarea id={id} aria-describedby={d} rows={3} maxLength={500} value={q.label} placeholder="Ej.: Declaro que toda la información entregada es verdadera y completa." onChange={(e) => set(i, { label: e.target.value })} />
              : <input id={id} maxLength={200} value={q.label} placeholder="Ej.: Talla de polera" onChange={(e) => set(i, { label: e.target.value })} />}</Input>
            <Input label="Tipo de respuesta">{(id) => <select id={id} value={q.type} onChange={(e) => { const type = e.target.value as EventQuestion['type']; onChange(questions.map((p, j) => (j === i ? { ...p, type, label: type !== 'yesno' ? p.label.slice(0, 200) : p.label, options: type === 'select' ? (p.options?.length ? p.options : ['']) : undefined } : p.showIf?.questionId === q.id ? { ...p, showIf: null } : p))); }}>{TYPES.filter((t) => t.value !== 'birthdate' || q.type === 'birthdate' || !questions.some((p) => p.type === 'birthdate')).map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}</select>}</Input>
            <label className={s.check}><input type="checkbox" checked={q.required} onChange={(e) => set(i, { required: e.target.checked })} />{q.type === 'yesno' ? 'Debe aceptarla para inscribirse' : 'Respuesta obligatoria'}</label>
            <ShowIfPicker q={q} earlier={questions.slice(0, i)} onChange={(showIf) => set(i, { showIf })} />
            {q.type === 'select' && (
              <Input label="Opciones" hint="Una por línea. Ej.: S, M, L, XL." wide>{(id, d) => <textarea id={id} aria-describedby={d} rows={4} value={(q.options ?? []).join('\n')} onChange={(e) => set(i, { options: e.target.value.split('\n').map((o) => o.slice(0, 80)).slice(0, 20) })} />}</Input>
            )}
          </div>
        </fieldset>
      ))}
      <button type="button" className={s.button} disabled={questions.length >= 15} onClick={() => onChange([...questions, { id: newId(), label: '', type: 'text', required: false }])}><Plus size={16} />Agregar pregunta</button>
    </div>
  );
}

/** «Mostrar solo si…»: depende de una pregunta anterior de opciones o casilla. */
function ShowIfPicker({ q, earlier, onChange }: { q: EventQuestion; earlier: EventQuestion[]; onChange: (v: EventQuestion['showIf']) => void }) {
  const sources = earlier.filter((p) => (p.type === 'select' && (p.options ?? []).some((o) => o.trim())) || p.type === 'yesno');
  if (!sources.length && !q.showIf) return null;
  const src = sources.find((p) => p.id === q.showIf?.questionId);
  const values: { label: string; value: string | boolean }[] = !src ? [] : src.type === 'yesno' ? [{ label: 'La marcó', value: true }, { label: 'No la marcó', value: false }] : (src.options ?? []).filter((o) => o.trim()).map((o) => ({ label: o, value: o }));
  const encode = (v: string | boolean) => JSON.stringify(v);
  return (
    <div className={`${s.wide} ${v.showIf}`}>
      <Input label="Mostrar">{(id) => <select id={id} value={q.showIf?.questionId ?? ''} onChange={(e) => { const p = sources.find((x) => x.id === e.target.value); onChange(p ? { questionId: p.id, equals: p.type === 'yesno' ? true : (p.options ?? []).find((o) => o.trim()) ?? '' } : null); }}>
        <option value="">Siempre</option>{sources.map((p) => <option key={p.id} value={p.id}>Solo si «{p.label.length > 60 ? `${p.label.slice(0, 60)}…` : p.label}» es…</option>)}</select>}</Input>
      {src && <Input label="Respuesta">{(id) => <select id={id} value={encode(q.showIf!.equals)} onChange={(e) => onChange({ questionId: src.id, equals: JSON.parse(e.target.value) })}>{values.map((o) => <option key={o.label} value={encode(o.value)}>{o.label}</option>)}</select>}</Input>}
    </div>
  );
}

/** Antes de guardar: opciones sin líneas vacías y condiciones que siguen siendo válidas. */
export function cleanQuestions(questions: EventQuestion[] | undefined) {
  const list = (questions ?? []).map((q) => (q.type === 'select' ? { ...q, options: (q.options ?? []).map((o) => o.trim()).filter(Boolean) } : { ...q, options: undefined }));
  return list.map((q, i) => {
    if (!q.showIf) { const { showIf: _s, ...rest } = q; return rest; }
    const src = list.slice(0, i).find((p) => p.id === q.showIf!.questionId);
    const ok = src && (src.type === 'yesno' ? typeof q.showIf.equals === 'boolean' : src.type === 'select' && (src.options ?? []).includes(q.showIf.equals as string));
    if (ok) return q;
    const { showIf: _s, ...rest } = q; return rest;
  });
}
