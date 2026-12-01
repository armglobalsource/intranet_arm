'use client';

// Notas de contexto: explican una semana con volumen inusual (p. ej. la semana de Navidad)
// para que el salto no se lea como un error. Se ven en rojo aquí, en Evolución, en
// Proyecciones (esa semana no entra en la base) y en el reporte semanal.

import { useState } from 'react';
import { AlertTriangle, Pencil, Plus, Trash2 } from 'lucide-react';
import { apiErrorMessage } from '@/lib/api';
import { useDeleteStatisticsNote, useSaveStatisticsNote, useStatisticsNotes, type StatisticsNote } from '@/hooks/useStatisticsAdmin';

const DAY = 86400000;
const key = (ms: number) => new Date(ms).toISOString().slice(0, 10);
export function mondayOfKey(date: string) {
  const ms = Date.parse(`${date}T12:00:00Z`);
  return key(ms - ((new Date(ms).getUTCDay() + 6) % 7) * DAY);
}
const label = (date: string) => new Date(`${date}T12:00:00Z`).toLocaleDateString('es-CL', { day: 'numeric', month: 'short', timeZone: 'UTC' });
export const weekRange = (semana: string) => `${label(semana)} al ${label(key(Date.parse(`${semana}T12:00:00Z`) + 6 * DAY))}`;

const input = 'w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 focus:outline-emerald-500';

/** Lista de notas en rojo (solo lectura). */
export function ContextNotesList({ notes, compact = false }: { notes: StatisticsNote[]; compact?: boolean }) {
  if (!notes.length) return null;
  return (
    <ul className="space-y-2" aria-label="Notas de contexto">
      {notes.map((n) => (
        <li key={n.id} className={`flex gap-2 rounded-xl border px-3 py-2 text-sm ${n.inusual ? 'border-red-200 bg-red-50 text-red-800' : 'border-slate-200 bg-slate-50 text-slate-700'}`}>
          <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
          <span className="min-w-0">
            <strong>{n.campus ?? 'Todos los campus'} · Semana del {weekRange(n.semana)}{n.inusual ? ' · Volumen inusual' : ''}:</strong> {n.texto}
            {!compact && n.autor && <span className="block text-xs opacity-80">Nota de {n.autor}</span>}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Notas del rango, con alta, edición y borrado para el equipo de Estadísticas. */
export function ContextNotesPanel({ desde, hasta, campuses, defaultWeek, canManage }: {
  desde: string; hasta: string; campuses: { id: number; name: string }[]; defaultWeek: string; canManage: boolean;
}) {
  const notes = useStatisticsNotes(desde, hasta);
  const save = useSaveStatisticsNote();
  const remove = useDeleteStatisticsNote();
  const empty = { campusId: '', semana: defaultWeek, texto: '', inusual: true };
  const [form, setForm] = useState<typeof empty | null>(null);
  const [error, setError] = useState('');
  const [confirm, setConfirm] = useState<string | null>(null);
  const list = notes.data ?? [];

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!form) return;
    if (!form.texto.trim()) return setError('Escribe la nota.');
    setError('');
    try {
      await save.mutateAsync({ campusId: form.campusId ? Number(form.campusId) : null, semana: form.semana, texto: form.texto.trim(), inusual: form.inusual });
      setForm(null);
    } catch (err) { setError(apiErrorMessage(err, 'No se pudo guardar la nota')); }
  }
  function edit(n: StatisticsNote) {
    setForm({ campusId: n.campusId ? String(n.campusId) : '', semana: n.semana, texto: n.texto, inusual: n.inusual });
    setError('');
  }

  if (!canManage && !list.length) return null;
  return (
    <section aria-label="Notas de contexto" className="space-y-3 rounded-2xl border border-red-100 bg-white p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="font-bold text-slate-900">Notas de contexto</h2>
          <p className="text-xs text-slate-500">Explican semanas con volumen inusual (Navidad, campañas, cortes). Se marcan en rojo en los gráficos y en el reporte semanal.</p>
        </div>
        {canManage && !form && <button type="button" onClick={() => { setForm(empty); setError(''); }} className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-white px-3 py-2 text-sm font-semibold text-red-700"><Plus size={15} aria-hidden="true" />Agregar nota</button>}
      </div>
      {notes.isError && <p role="alert" className="text-sm text-red-700">No se pudieron cargar las notas.</p>}
      {list.length > 0 && (
        <ul className="space-y-2">
          {list.map((n) => (
            <li key={n.id} className={`flex flex-wrap items-start gap-2 rounded-xl border px-3 py-2 text-sm ${n.inusual ? 'border-red-200 bg-red-50 text-red-800' : 'border-slate-200 bg-slate-50 text-slate-700'}`}>
              <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <strong>{n.campus ?? 'Todos los campus'} · Semana del {weekRange(n.semana)}{n.inusual ? ' · Volumen inusual' : ''}:</strong> {n.texto}
                {n.autor && <span className="block text-xs opacity-80">Nota de {n.autor}</span>}
              </span>
              {canManage && (confirm === n.id ? (
                <span className="flex items-center gap-2 text-xs font-semibold">¿Eliminar?
                  <button type="button" className="rounded-lg bg-red-700 px-2 py-1 text-white" onClick={() => { void remove.mutateAsync(n.id).finally(() => setConfirm(null)); }}>Sí, eliminar</button>
                  <button type="button" className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-slate-700" onClick={() => setConfirm(null)}>No</button>
                </span>
              ) : (
                <span className="flex gap-1">
                  <button type="button" aria-label={`Editar nota de ${n.campus ?? 'todos los campus'}`} onClick={() => edit(n)} className="rounded-lg p-1.5 hover:bg-white"><Pencil size={15} /></button>
                  <button type="button" aria-label={`Eliminar nota de ${n.campus ?? 'todos los campus'}`} onClick={() => setConfirm(n.id)} className="rounded-lg p-1.5 hover:bg-white"><Trash2 size={15} /></button>
                </span>
              ))}
            </li>
          ))}
        </ul>
      )}
      {!list.length && !form && !notes.isLoading && <p className="text-sm text-slate-500">No hay notas en estas semanas.</p>}
      {form && (
        <form onSubmit={submit} className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:grid-cols-2" aria-label="Nota de contexto">
          <label className="grid gap-1.5 text-xs font-semibold text-slate-600">Campus
            <select className={input} value={form.campusId} onChange={(e) => setForm({ ...form, campusId: e.target.value })}>
              <option value="">Todos los campus</option>
              {campuses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
          <label className="grid gap-1.5 text-xs font-semibold text-slate-600">Semana (elige cualquier día)
            <input type="date" required className={input} value={form.semana} onChange={(e) => setForm({ ...form, semana: e.target.value ? mondayOfKey(e.target.value) : form.semana })} />
            <span className="font-normal text-slate-500">Semana del {weekRange(mondayOfKey(form.semana))}</span>
          </label>
          <label className="grid gap-1.5 text-xs font-semibold text-slate-600 sm:col-span-2">Nota
            <textarea className={input} rows={2} maxLength={500} value={form.texto} placeholder="Ej.: Semana de Navidad: encuentro especial con invitados, la asistencia se duplicó." onChange={(e) => setForm({ ...form, texto: e.target.value })} />
          </label>
          <label className="flex items-start gap-2 text-sm text-slate-700 sm:col-span-2">
            <input type="checkbox" className="mt-1" checked={form.inusual} onChange={(e) => setForm({ ...form, inusual: e.target.checked })} />
            <span><strong>Volumen inusual</strong> · se marca en rojo y esa semana no entra en la base de las proyecciones.</span>
          </label>
          {error && <p role="alert" className="text-sm font-semibold text-red-700 sm:col-span-2">{error}</p>}
          <div className="flex flex-wrap justify-end gap-2 sm:col-span-2">
            <button type="button" onClick={() => setForm(null)} className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-600">Cancelar</button>
            <button type="submit" disabled={save.isPending} className="rounded-xl bg-red-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">{save.isPending ? 'Guardando…' : 'Guardar nota'}</button>
          </div>
        </form>
      )}
    </section>
  );
}
