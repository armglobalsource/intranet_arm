'use client';

// Equipo de eventos: quién ve el menú Eventos y con qué nivel. El acceso se suma al rol de la
// persona (no lo reemplaza). Quien administra los eventos de un campus suma organizadores y
// personal de puerta de su campus; el resto de los niveles los asigna un administrador general.

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Search, ShieldCheck, UserMinus, UserPlus } from 'lucide-react';
import { apiErrorMessage } from '@/lib/api';
import { usePermissions } from '@/hooks/usePermissions';
import { EVENT_TEAM_LEVELS, useEventTeam, useEventTeamCandidates, useEventTeamMembership, type EventTeamLevel, type EventTeamMember } from '@/hooks/useEventTeam';

function useDebounced(value: string, ms = 300) {
  const [v, setV] = useState(value);
  useEffect(() => { const t = setTimeout(() => setV(value), ms); return () => clearTimeout(t); }, [value, ms]);
  return v;
}

export function canOpenEventTeam(isAdmin: boolean, can: (p: string) => boolean) {
  return isAdmin || can('roles:manage') || can('eventos:manageAll') || can('eventos:manageCampus');
}

function LevelBadge({ level, byRole = false }: { level: EventTeamLevel; byRole?: boolean }) {
  return <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${byRole ? 'bg-slate-100 text-slate-600' : 'bg-indigo-50 text-indigo-700'}`}>{byRole ? 'Por su rol: ' : ''}{EVENT_TEAM_LEVELS[level].label}</span>;
}

export function EventTeam() {
  const router = useRouter();
  const { isAdmin, can } = usePermissions();
  const allowed = canOpenEventTeam(isAdmin, can);
  useEffect(() => { if (!allowed) router.replace('/dashboard'); }, [allowed, router]);
  const team = useEventTeam(allowed);
  const { setLevel, remove } = useEventTeamMembership();
  const niveles = team.data?.niveles ?? [];
  const [nivel, setNivel] = useState<EventTeamLevel | null>(null);
  const chosen = nivel && niveles.includes(nivel) ? nivel : niveles[niveles.length - 1] ?? null;
  const [q, setQ] = useState('');
  const term = useDebounced(q);
  const candidates = useEventTeamCandidates(term, allowed);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirm, setConfirm] = useState<number | null>(null);

  async function grant(p: EventTeamMember, level: EventTeamLevel) {
    setNotice(null);
    try {
      await setLevel.mutateAsync({ userId: p.id, nivel: level });
      setNotice({ ok: true, text: `${p.nombre} ahora tiene «${EVENT_TEAM_LEVELS[level].label}» en Eventos. Conserva su rol; verá el menú al recargar la página.` });
      setQ('');
    } catch (err) { setNotice({ ok: false, text: apiErrorMessage(err, 'No se pudo dar el acceso') }); }
  }
  async function revoke(p: EventTeamMember) {
    setNotice(null);
    try {
      await remove.mutateAsync(p.id);
      setNotice({ ok: true, text: `${p.nombre} ya no tiene el acceso dado desde el equipo de eventos.${p.nivelPorRol ? ' Mantiene lo que trae su rol.' : ''}` });
    } catch (err) { setNotice({ ok: false, text: apiErrorMessage(err, 'No se pudo quitar el acceso') }); }
    setConfirm(null);
  }

  if (!allowed) return null;
  const miembros = team.data?.miembros ?? [];
  const busy = setLevel.isPending || remove.isPending;
  return (
    <div className="mx-auto max-w-4xl space-y-4 pb-10">
      <header>
        <p className="text-[11px] font-bold uppercase tracking-widest text-indigo-700">Eventos</p>
        <h1 className="mt-1 text-2xl font-bold text-slate-900">Equipo de eventos</h1>
        <p className="mt-1 max-w-2xl text-sm text-slate-600">
          Da acceso al menú Eventos con un clic. El acceso <strong>se suma</strong> al rol de la persona: no pierde nada de lo que ya tenía.
          {team.data?.ambito === 'campus' && ' Como administras los eventos de tu campus, puedes sumar organizadores y personal de puerta de tu campus.'}
        </p>
      </header>

      {notice && <p role={notice.ok ? 'status' : 'alert'} className={`rounded-xl border px-4 py-3 text-sm font-semibold ${notice.ok ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-red-200 bg-red-50 text-red-700'}`}>{notice.text}</p>}

      <section aria-label="Dar acceso" className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
        <h2 className="flex items-center gap-2 font-bold text-slate-900"><UserPlus size={18} className="text-indigo-700" aria-hidden="true" />Dar acceso a una persona</h2>
        <fieldset>
          <legend className="text-sm font-semibold text-slate-700">1. Elige el nivel</legend>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {niveles.map((l) => (
              <label key={l} className={`flex cursor-pointer gap-3 rounded-xl border p-3 text-sm ${chosen === l ? 'border-indigo-500 bg-indigo-50' : 'border-slate-200 bg-white'}`}>
                <input type="radio" name="nivel" value={l} checked={chosen === l} onChange={() => setNivel(l)} className="mt-1 accent-indigo-700" />
                <span><strong className="block text-slate-900">{EVENT_TEAM_LEVELS[l].label}</strong><span className="text-slate-600">{EVENT_TEAM_LEVELS[l].description}</span></span>
              </label>
            ))}
          </div>
        </fieldset>
        <label className="block">
          <span className="text-sm font-semibold text-slate-700">2. Busca a la persona</span>
          <span className="relative mt-2 block">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nombre o correo (mínimo 2 letras)" aria-label="Buscar persona"
              className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm focus:outline-indigo-500" />
          </span>
        </label>
        {term.trim().length >= 2 && (candidates.isLoading ? <p className="text-sm text-slate-500">Buscando…</p>
          : candidates.isError ? <p role="alert" className="text-sm text-red-700">{apiErrorMessage(candidates.error, 'No se pudo buscar')}</p>
          : !(candidates.data ?? []).length ? <p className="text-sm text-slate-500">No encontramos cuentas activas con «{term}»{team.data?.ambito === 'campus' ? ' en tu campus' : ''}.</p>
          : (
            <ul className="divide-y divide-slate-100" aria-label="Resultados">
              {(candidates.data ?? []).map((c) => {
                const locked = !!c.nivel && !niveles.includes(c.nivel);
                const noCampus = chosen === 'campus' && c.campusId == null;
                return (
                  <li key={c.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
                    <span className="min-w-0 flex-1"><strong className="block text-slate-900">{c.nombre}</strong>
                      <span className="text-xs text-slate-500">{c.email}{c.campus ? ` · ${c.campus}` : ' · sin campus'}{c.rol ? ` · Rol: ${c.rol === 'user' ? 'usuario' : c.rol}` : ''}</span>
                      <span className="mt-1 flex flex-wrap gap-1.5">{c.nivel && <LevelBadge level={c.nivel} />}{c.nivelPorRol && <LevelBadge level={c.nivelPorRol} byRole />}</span>
                      {noCampus && <span className="mt-1 block text-xs font-semibold text-amber-800">Asígnale un campus en Personas antes de darle este nivel.</span>}
                    </span>
                    {c.esAdministrador ? <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">Acceso total (administrador)</span>
                      : c.nivel === chosen ? <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">Ya tiene este nivel</span>
                      : chosen && !locked && !noCampus && <button type="button" onClick={() => void grant(c, chosen)} disabled={busy} className="rounded-xl bg-indigo-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">{c.nivel ? `Cambiar a ${EVENT_TEAM_LEVELS[chosen].label}` : 'Dar acceso'}</button>}
                  </li>
                );
              })}
            </ul>
          ))}
      </section>

      <section aria-label="Equipo actual" className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
        <h2 className="flex items-center gap-2 font-bold text-slate-900"><ShieldCheck size={18} className="text-indigo-700" aria-hidden="true" />Quiénes tienen acceso{miembros.length ? ` · ${miembros.length}` : ''}</h2>
        <p className="mt-1 text-xs text-slate-500">Los administradores del sistema tienen acceso total y no aparecen aquí. «Por su rol» se cambia en Directorio → Roles.</p>
        {team.isError ? <p role="alert" className="mt-3 text-sm text-red-700">{apiErrorMessage(team.error, 'No se pudo cargar el equipo')}</p>
          : team.isLoading ? <p className="mt-3 text-sm text-slate-500">Cargando…</p>
          : !miembros.length ? <p className="mt-3 text-sm text-slate-500">Todavía no hay nadie con acceso a Eventos.</p>
          : (
            <ul className="mt-3 divide-y divide-slate-100">
              {miembros.map((m) => {
                const editable = !!m.nivel && niveles.includes(m.nivel);
                return (
                  <li key={m.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
                    <span className="min-w-0 flex-1"><strong className="block text-slate-900">{m.nombre}</strong>
                      <span className="text-xs text-slate-500">{m.email}{m.campus ? ` · ${m.campus}` : ''}{m.rol && m.rol !== 'user' ? ` · Rol: ${m.rol}` : ''}</span>
                      <span className="mt-1 flex flex-wrap gap-1.5">{m.nivel && <LevelBadge level={m.nivel} />}{m.nivelPorRol && <LevelBadge level={m.nivelPorRol} byRole />}</span>
                    </span>
                    {editable && (confirm === m.id ? (
                      <span className="flex items-center gap-2 text-xs font-semibold text-slate-700">¿Quitar el acceso?
                        <button type="button" onClick={() => void revoke(m)} disabled={busy} className="rounded-lg bg-red-700 px-3 py-1.5 text-white">Sí, quitar</button>
                        <button type="button" onClick={() => setConfirm(null)} className="rounded-lg border border-slate-200 px-3 py-1.5">No</button>
                      </span>
                    ) : <button type="button" onClick={() => setConfirm(m.id)} aria-label={`Quitar acceso a ${m.nombre}`} className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold text-red-700 hover:bg-red-50"><UserMinus size={15} aria-hidden="true" />Quitar acceso</button>)}
                  </li>
                );
              })}
            </ul>
          )}
      </section>
    </div>
  );
}
