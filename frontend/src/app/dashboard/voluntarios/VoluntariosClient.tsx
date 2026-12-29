'use client';

// Voluntarios: cada persona ve lo que le toca. Todos tienen «Mi servicio»; líderes, pastores y
// administradores de campus suman la convocatoria de la semana y los equipos.

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { apiErrorMessage } from '@/lib/api';
import { lunesDe } from '@/lib/conexion-report';
import { NIVELES } from '@/lib/voluntarios';
import { useVoluntariosInicio } from '@/hooks/useVoluntarios';
import { ConvocatoriaView } from './ConvocatoriaView';
import { EquiposView } from './EquiposView';
import { MiServicioView } from './MiServicioView';
import s from './voluntarios.module.css';

type Vista = 'servicio' | 'convocatoria' | 'equipos';

export function VoluntariosClient() {
  const router = useRouter(), pathname = usePathname() ?? '', params = useSearchParams();
  const { data, isError, error, refetch } = useVoluntariosInicio();

  if (isError) return <div className={s.page}><Titulo /><section className={s.card}><p role="alert">{apiErrorMessage(error, 'No pudimos cargar Voluntarios.')}</p><button type="button" className={s.btn} onClick={() => void refetch()}>Reintentar</button></section></div>;
  if (!data) return <div className={s.page}><Titulo /><p role="status" className={s.muted}>Cargando…</p></div>;

  const gestiona = data.campuses.length > 0;
  const pedida = params?.get('vista');
  const vista: Vista = !gestiona ? 'servicio'
    : pedida === 'servicio' || pedida === 'convocatoria' || pedida === 'equipos' ? pedida
    : data.porResponder > 0 ? 'servicio' : 'convocatoria';
  const propio = data.equipos[0]?.campusId;
  const campus = data.campuses.find((c) => String(c.id) === params?.get('campus')) ?? data.campuses.find((c) => c.id === propio) ?? data.campuses[0];
  const semanaParam = params?.get('semana') ?? '';
  const semana = /^\d{4}-\d{2}-\d{2}$/.test(semanaParam) && !Number.isNaN(Date.parse(semanaParam)) ? lunesDe(semanaParam) : data.semana;

  function ir(cambios: Record<string, string | null>) {
    const next = new URLSearchParams(params?.toString() ?? '');
    for (const [k, v] of Object.entries(cambios)) if (v === null) next.delete(k); else next.set(k, v);
    router.push(`${pathname}?${next}`, { scroll: false });
  }
  const tabs: { id: Vista; label: string }[] = [{ id: 'convocatoria', label: 'Convocatoria' }, { id: 'equipos', label: 'Equipos' }, { id: 'servicio', label: 'Mi servicio' }];

  return (
    <div className={s.page}>
      <Titulo />
      {gestiona && (
        <nav className={s.tabs} aria-label="Secciones de Voluntarios">
          {tabs.map((t) => <button key={t.id} type="button" aria-current={vista === t.id ? 'page' : undefined} onClick={() => ir({ vista: t.id, equipo: null })}>
            {t.label}{t.id === 'servicio' && data.porResponder > 0 && <span className={s.badge} aria-label={`${data.porResponder} por responder`}>{data.porResponder}</span>}
          </button>)}
        </nav>
      )}
      {vista !== 'servicio' && campus && (
        <div className={s.campusBar}>
          {data.campuses.length > 1 ? (
            <label className={s.field}>Campus
              <select value={campus.id} onChange={(e) => ir({ campus: e.target.value, equipo: null })}>{data.campuses.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}</select>
            </label>
          ) : <strong>{campus.nombre}</strong>}
          <span className={s.muted}>{NIVELES[campus.nivel]}</span>
        </div>
      )}
      {vista === 'servicio' ? <MiServicioView />
        : vista === 'equipos' ? <EquiposView key={campus.id} campusId={campus.id} />
        : <ConvocatoriaView key={campus.id} campusId={campus.id} semana={semana} hoy={data.hoy} equipoId={params?.get('equipo') ?? null}
            onSemana={(v) => ir({ semana: v })} onEquipo={(v) => ir({ equipo: v })} onEquipos={() => ir({ vista: 'equipos', equipo: null })} />}
    </div>
  );
}

function Titulo() {
  return <header className={s.header}><h1>Voluntarios</h1><p className={s.muted}>Equipos, disponibilidad y quién sirve cada semana.</p></header>;
}
