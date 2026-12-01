'use client';

// Equipo de Estadísticas: quién administra el módulo. Un administrador del sistema
// da o quita el acceso buscando a la persona, sin pasar por Roles y permisos.

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Search, ShieldCheck, UserMinus, UserPlus } from 'lucide-react';
import { apiErrorMessage } from '@/lib/api';
import { usePermissions } from '@/hooks/usePermissions';
import { STATS_ROOT } from '@/lib/statistics-navigation';
import { useStatisticsTeam, useTeamCandidates, useTeamMembership, type TeamCandidate } from '@/hooks/useStatisticsAdmin';

const CAN = [
  'Ver las estadísticas y el reporte semanal de todos los campus.',
  'Registrar reportes pendientes de cualquier campus (los aprueba el administrador del campus).',
  'Corregir cifras de reportes ya aprobados: el reporte sigue aprobado y la corrección queda registrada con su nombre.',
  'Escribir notas de contexto para semanas con volumen inusual (se ven en rojo).',
];

function useDebounced(value: string, ms = 300) {
  const [v, setV] = useState(value);
  useEffect(() => { const t = setTimeout(() => setV(value), ms); return () => clearTimeout(t); }, [value, ms]);
  return v;
}

export function EquipoEstadisticasClient() {
  const router = useRouter();
  const { isAdmin, can } = usePermissions();
  const canManage = isAdmin || can('estadisticas:manage');
  const canAssign = isAdmin || can('roles:manage');
  useEffect(() => { if (!canManage) router.replace('/dashboard'); }, [canManage, router]);
  const team = useStatisticsTeam(canManage);
  const { add, remove } = useTeamMembership();
  const [q, setQ] = useState('');
  const term = useDebounced(q);
  const candidates = useTeamCandidates(term, canAssign);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirm, setConfirm] = useState<number | null>(null);

  async function grant(c: TeamCandidate) {
    setNotice(null);
    try {
      await add.mutateAsync(c.id);
      setNotice({ ok: true, text: `${c.nombre} ya es administrador de Estadísticas. Verá los cambios al recargar la página.` });
      setQ('');
    } catch (err) { setNotice({ ok: false, text: apiErrorMessage(err, 'No se pudo dar el acceso') }); }
  }
  async function revoke(id: number, nombre: string) {
    setNotice(null);
    try {
      await remove.mutateAsync(id);
      setNotice({ ok: true, text: `${nombre} ya no administra Estadísticas. Quedó con el rol básico de usuario.` });
    } catch (err) { setNotice({ ok: false, text: apiErrorMessage(err, 'No se pudo quitar el acceso') }); }
    setConfirm(null);
  }

  if (!canManage) return null;
  const miembros = team.data?.miembros ?? [];
  return (
    <div className="mx-auto max-w-4xl space-y-4 pb-10">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-widest text-emerald-700">Estadísticas</p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">Equipo de Estadísticas</h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-600">Las personas que administran el módulo. {canAssign ? 'Busca a alguien para darle acceso o quítaselo con un clic.' : 'Para sumar a alguien, pídeselo a un administrador del sistema.'}</p>
        </div>
        <div className="flex flex-wrap gap-2"><Link href={`${STATS_ROOT}/manual`} className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700">Manual de uso</Link><Link href={STATS_ROOT} className="rounded-xl border border-emerald-200 bg-white px-4 py-2.5 text-sm font-semibold text-emerald-700">Ver estadísticas</Link></div>
      </header>

      {notice && <p role={notice.ok ? 'status' : 'alert'} className={`rounded-xl border px-4 py-3 text-sm font-semibold ${notice.ok ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-red-200 bg-red-50 text-red-700'}`}>{notice.text}</p>}

      <section aria-label="Administradores del módulo" className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
        <h2 className="flex items-center gap-2 font-bold text-slate-900"><ShieldCheck size={18} className="text-emerald-700" aria-hidden="true" />Administradores{miembros.length ? ` · ${miembros.length}` : ''}</h2>
        {team.isError ? <p role="alert" className="mt-3 text-sm text-red-700">{apiErrorMessage(team.error, 'No se pudo cargar el equipo')}</p>
          : team.isLoading ? <p className="mt-3 text-sm text-slate-500">Cargando…</p>
          : !team.data?.rol ? <p className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">Falta configurar el rol del equipo de Estadísticas (migración del módulo pendiente).</p>
          : !miembros.length ? <p className="mt-3 text-sm text-slate-500">Todavía no hay administradores.</p>
          : (
            <ul className="mt-3 divide-y divide-slate-100">
              {miembros.map((m) => (
                <li key={m.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3">
                  <span className="min-w-0 flex-1"><strong className="block text-slate-900">{m.nombre}</strong><span className="text-xs text-slate-500">{m.email}{m.campus ? ` · ${m.campus}` : ''}{m.estado !== 'active' ? ' · cuenta inactiva' : ''}</span></span>
                  {canAssign && (confirm === m.id ? (
                    <span className="flex items-center gap-2 text-xs font-semibold text-slate-700">¿Quitar el acceso?
                      <button type="button" onClick={() => void revoke(m.id, m.nombre)} disabled={remove.isPending} className="rounded-lg bg-red-700 px-3 py-1.5 text-white">Sí, quitar</button>
                      <button type="button" onClick={() => setConfirm(null)} className="rounded-lg border border-slate-200 px-3 py-1.5">No</button>
                    </span>
                  ) : <button type="button" onClick={() => setConfirm(m.id)} className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold text-red-700 hover:bg-red-50"><UserMinus size={15} aria-hidden="true" />Quitar acceso</button>)}
                </li>
              ))}
            </ul>
          )}
      </section>

      {canAssign && team.data?.rol && (
        <section aria-label="Dar acceso" className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
          <h2 className="flex items-center gap-2 font-bold text-slate-900"><UserPlus size={18} className="text-emerald-700" aria-hidden="true" />Dar acceso a una persona</h2>
          <label className="relative block">
            <span className="sr-only">Buscar persona</span>
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nombre o correo (mínimo 2 letras)" aria-label="Buscar persona"
              className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm focus:outline-emerald-500" />
          </label>
          {term.trim().length >= 2 && (candidates.isLoading ? <p className="text-sm text-slate-500">Buscando…</p>
            : candidates.isError ? <p role="alert" className="text-sm text-red-700">{apiErrorMessage(candidates.error, 'No se pudo buscar')}</p>
            : !(candidates.data ?? []).length ? <p className="text-sm text-slate-500">No encontramos cuentas activas con «{term}».</p>
            : (
              <ul className="divide-y divide-slate-100" aria-label="Resultados">
                {(candidates.data ?? []).map((c) => {
                  const replaces = !c.enEquipo && !c.esAdministrador && c.rol && c.rol !== 'user';
                  return (
                    <li key={c.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3">
                      <span className="min-w-0 flex-1"><strong className="block text-slate-900">{c.nombre}</strong>
                        <span className="text-xs text-slate-500">{c.email}{c.campus ? ` · ${c.campus}` : ''}{c.rol ? ` · Rol actual: ${c.rol === 'user' ? 'usuario' : c.rol}` : ''}</span>
                        {replaces && <span className="mt-1 block text-xs font-semibold text-amber-800">Su rol «{c.rol}» se reemplaza por «{team.data?.rol}».</span>}
                      </span>
                      {c.enEquipo ? <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">Ya está en el equipo</span>
                        : c.esAdministrador ? <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">Acceso total (administrador)</span>
                        : <button type="button" onClick={() => void grant(c)} disabled={add.isPending} className="rounded-xl bg-emerald-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">{replaces ? 'Dar acceso y reemplazar rol' : 'Dar acceso'}</button>}
                    </li>
                  );
                })}
              </ul>
            ))}
        </section>
      )}

      <section aria-label="Qué puede hacer el equipo" className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700 sm:p-5">
        <h2 className="font-bold text-slate-900">Qué puede hacer un administrador de Estadísticas</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5">{CAN.map((t) => <li key={t}>{t}</li>)}</ul>
        <p className="mt-2 text-xs text-slate-500">No aprueba reportes: eso sigue siendo del administrador de cada campus.</p>
      </section>
    </div>
  );
}
