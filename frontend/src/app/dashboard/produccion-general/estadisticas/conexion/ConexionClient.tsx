'use client';

// Reporte semanal del equipo de Conexión, pensado para llenarse desde el teléfono:
// se abre la semana, se agrega a cada persona nueva por encuentro y los totales se
// suman solos. El administrador del campus lo revisa aquí mismo y lo sube.

import { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Check, ChevronLeft, ChevronRight, Minus, Pencil, Plus, UserPlus } from 'lucide-react';
import { apiErrorMessage } from '@/lib/api';
import {
  contar, ESTADO_CONEXION, GRUPOS, listo, lunesDe, mismoEncuentro, nombreCorto, nombreSemana, rangoSemana, semanaInicial, sumarDias, unirEncuentros, VIAS,
  type EncuentroConexion, type PersonaNueva,
} from '@/lib/conexion-report';
import { useConexionRecientes, useGuardarConexion, useRevisarConexion, useSemanaConexion, type SemanaConexion } from '@/hooks/useConexion';
import { ReporteDialog } from '../registrar/ReporteDialog';
import { PersonaDialog } from './PersonaDialog';

const hoyEnSantiago = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Santiago' }).format(new Date());
const fechaCorta = (fecha: string) => new Date(`${fecha}T12:00:00Z`).toLocaleDateString('es-CL', { timeZone: 'UTC', day: 'numeric', month: 'long' });
const personas = (n: number) => `${n} ${n === 1 ? 'persona nueva' : 'personas nuevas'}`;
type Aviso = { ok: boolean; text: string } | null;

export function ConexionClient() {
  const router = useRouter();
  const params = useSearchParams();
  const hoy = hoyEnSantiago();
  const pedida = params?.get('semana') ?? '';
  const semana = /^\d{4}-\d{2}-\d{2}$/.test(pedida) && !Number.isNaN(Date.parse(pedida)) ? lunesDe(pedida) : semanaInicial(hoy);
  const campusId = Number(params?.get('campus')) || undefined;
  const query = useSemanaConexion(semana, campusId);
  const { data } = query;
  const [cambios, setCambios] = useState(false);
  const [destino, setDestino] = useState<string | null>(null);
  const [aviso, setAviso] = useState<Aviso>(null);

  // Cerrar o recargar la página con datos sin guardar pide confirmación.
  useEffect(() => {
    if (!cambios) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [cambios]);

  function abrir(href: string) { setDestino(null); setCambios(false); setAviso(null); router.replace(href); }
  function ir(nuevaSemana: string, nuevoCampus = data?.campus.id ?? campusId) {
    const href = `/dashboard/produccion-general/estadisticas/conexion?semana=${nuevaSemana}${nuevoCampus ? `&campus=${nuevoCampus}` : ''}`;
    if (cambios) setDestino(href); else abrir(href);
  }

  return (
    <div className="cx">
      <div className="cx-top">
        <p>Equipo de Conexión{data && data.campuses.length === 1 ? ` · ${data.campus.nombre}` : ''}</p>
        <h1>Personas nuevas</h1>
      </div>

      <div className="cx-week">
        <button type="button" className="cx-icon" aria-label="Semana anterior" onClick={() => ir(sumarDias(semana, -7))}><ChevronLeft size={20} aria-hidden="true" /></button>
        <p aria-live="polite"><strong>{nombreSemana(semana, hoy)}</strong><span>{rangoSemana(semana)}</span></p>
        <button type="button" className="cx-icon" aria-label="Semana siguiente" disabled={semana >= lunesDe(hoy)} onClick={() => ir(sumarDias(semana, 7))}><ChevronRight size={20} aria-hidden="true" /></button>
      </div>
      {data && data.campuses.length > 1 && (
        <label className="cx-field">Campus
          <select value={data.campus.id} onChange={(e) => ir(semana, Number(e.target.value))}>{data.campuses.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}</select>
        </label>
      )}

      {aviso && <p role={aviso.ok ? 'status' : 'alert'} className={`cx-notice ${aviso.ok ? 'cx-ok' : 'cx-bad'}`}>{aviso.text}</p>}
      {query.isLoading && <div role="status" className="cx-loading">Abriendo la semana…</div>}
      {query.isError && !data && (
        <div role="alert" className="cx-card cx-empty">
          <p>{apiErrorMessage(query.error, 'No pudimos abrir el reporte de Conexión.')}</p>
          <button type="button" className="cx-btn" onClick={() => void query.refetch()}>Reintentar</button>
        </div>
      )}
      {/* Cada versión guardada vuelve a armar el formulario con lo que quedó en la base. */}
      {data && <Reporte key={`${data.campus.id}|${data.semana.desde}|${data.reporte?.version ?? 0}`} data={data} onCambios={setCambios} onAviso={setAviso} />}

      <Recientes actual={data?.reporte?.id} onAbrir={ir} />

      {destino && (
        <ReporteDialog title="Tienes cambios sin guardar" onClose={() => setDestino(null)} actions={<>
          <button type="button" data-autofocus onClick={() => setDestino(null)} className="cx-btn cx-btn-main">Volver y guardar</button>
          <button type="button" onClick={() => abrir(destino)} className="cx-btn cx-btn-danger">Salir sin guardar</button>
        </>}><p>Si sales ahora, se pierde lo que ingresaste en esta semana.</p></ReporteDialog>
      )}
    </div>
  );
}

function Reporte({ data, onCambios, onAviso }: { data: SemanaConexion; onCambios: (v: boolean) => void; onAviso: (a: Aviso) => void }) {
  const { reporte, puede } = data;
  const guardado = reporte?.estado === 'enviado' || reporte?.estado === 'subido';
  const [editando, setEditando] = useState(puede.editar && !guardado);
  const [encuentros, setEncuentros] = useState(() => unirEncuentros(data.encuentros, reporte?.encuentros ?? []));
  const [lideres, setLideres] = useState(reporte?.lideres || (puede.editar && !reporte ? data.lideresAnteriores : '') || '');
  const [paso1, setPaso1] = useState(reporte?.paso1?.toString() ?? '');
  const [paso2, setPaso2] = useState(reporte?.paso2?.toString() ?? '');
  const [persona, setPersona] = useState<{ i: number; j?: number } | null>(null);
  const [agregando, setAgregando] = useState(false);
  const [devolviendo, setDevolviendo] = useState(false);
  const [observacion, setObservacion] = useState('');
  const [revisado, setRevisado] = useState(false);
  const guardar = useGuardarConexion();
  const revisar = useRevisarConexion();
  const cuenta = contar(encuentros);
  const listos = encuentros.filter(listo).length;
  const ocupado = guardar.isPending || revisar.isPending;

  const tocar = () => { onCambios(true); onAviso(null); };
  const cambiar = (i: number, patch: Partial<EncuentroConexion>) => { setEncuentros((all) => all.map((e, k) => (k === i ? { ...e, ...patch } : e))); tocar(); };

  const faltaLideres = !lideres.trim(), faltaPaso1 = paso1 === '', faltaPaso2 = paso2 === '';
  async function enviar(final: boolean) {
    const completo = final || guardado;
    if (completo && (listos < encuentros.length || !encuentros.length || faltaLideres || faltaPaso1 || faltaPaso2)) {
      setRevisado(true);
      onAviso({ ok: false, text: !encuentros.length ? 'Agrega al menos un encuentro.' : 'Falta completar lo marcado en rojo.' });
      requestAnimationFrame(() => document.querySelector('.cx [data-falta="true"]')?.scrollIntoView({ block: 'center' }));
      return;
    }
    try {
      await guardar.mutateAsync({
        campusId: data.campus.id, semana: data.semana.desde, lideres, encuentros,
        paso1: faltaPaso1 ? null : Number(paso1), paso2: faltaPaso2 ? null : Number(paso2), enviar: final, version: reporte?.version ?? null,
      });
      onCambios(false);
      onAviso({ ok: true, text: final ? (puede.revisar ? 'Reporte enviado. Revísalo y toca «Subir reporte» para que cuente en Estadísticas.' : '¡Listo! El reporte quedó enviado. Quien aprueba en tu campus lo revisará.') : guardado ? 'Cambios guardados.' : 'Avance guardado. Puedes seguir después.' });
    } catch (err) { onAviso({ ok: false, text: apiErrorMessage(err, 'No se pudo guardar. Revisa tu conexión e inténtalo de nuevo.') }); }
  }
  async function resolver(texto?: string) {
    if (!reporte) return;
    try {
      await revisar.mutateAsync({ id: reporte.id, version: reporte.version, observacion: texto });
      onAviso({ ok: true, text: texto === undefined ? 'Reporte subido: ya cuenta en Estadísticas.' : 'Reporte devuelto al equipo de Conexión.' });
    } catch (err) { onAviso({ ok: false, text: apiErrorMessage(err, 'No se pudo guardar la revisión.') }); }
  }

  if (!reporte && !puede.editar) return <div className="cx-card cx-empty"><p>Todavía no hay un reporte subido de esta semana.</p></div>;

  return (
    <>
      <div className="cx-status">
        <span className={`cx-pill cx-pill-${reporte?.estado ?? 'borrador'}`}>{reporte ? ESTADO_CONEXION[reporte.estado] : 'Sin empezar'}</span>
        {editando && encuentros.length > 0 && <span>{listos} de {encuentros.length} encuentros listos</span>}
        {!editando && puede.editar && <button type="button" className="cx-link" onClick={() => setEditando(true)}><Pencil size={14} aria-hidden="true" />Corregir</button>}
      </div>
      {reporte?.estado === 'observado' && reporte.observacion && <p className="cx-notice cx-bad"><strong>Para corregir:</strong> {reporte.observacion}</p>}

      {encuentros.map((e, i) => {
        const futuro = e.fecha > data.hoy;
        const general = data.general.find((g) => mismoEncuentro(g, e));
        const difiere = general?.nuevos != null && listo(e) && general.nuevos !== e.nuevos.length;
        const falta = revisado && !listo(e);
        const agregado = !data.encuentros.some((a) => mismoEncuentro(a, e));
        return (
          <section key={`${e.fecha}|${e.encuentro}`} aria-label={`${nombreCorto(e.encuentro)}, ${fechaCorta(e.fecha)}`} data-falta={falta} className="cx-card">
            <div className="cx-card-head">
              <div><h2>{nombreCorto(e.encuentro)}</h2><p>{fechaCorta(e.fecha)}</p></div>
              {e.nuevos.length > 0 && <strong className="cx-count" aria-label={personas(e.nuevos.length)}>{e.nuevos.length}</strong>}
              {e.sinNuevos && <span className="cx-done"><Check size={15} aria-hidden="true" />Sin nuevos</span>}
            </div>
            {e.nuevos.length > 0 && (
              <ul className="cx-people">
                {e.nuevos.map((p, j) => {
                  const texto = <Persona persona={p} />;
                  return <li key={j}>{editando ? <button type="button" aria-label={`Editar ${p.nombre ?? GRUPOS.find((g) => g.key === p.grupo)!.label}`} onClick={() => setPersona({ i, j })}>{texto}<Pencil size={15} aria-hidden="true" /></button> : <div>{texto}</div>}</li>;
                })}
              </ul>
            )}
            {editando && (futuro ? <p className="cx-hint">Todavía no ocurre.</p> : (
              <div className="cx-card-actions">
                <button type="button" className="cx-btn cx-btn-add" onClick={() => setPersona({ i })}><UserPlus size={18} aria-hidden="true" />Agregar persona</button>
                {!e.nuevos.length && <button type="button" aria-pressed={e.sinNuevos} className="cx-btn" onClick={() => cambiar(i, { sinNuevos: !e.sinNuevos })}>{e.sinNuevos ? 'Deshacer' : 'Sin nuevos'}</button>}
                {agregado && !e.nuevos.length && <button type="button" className="cx-btn cx-btn-danger" onClick={() => { setEncuentros((all) => all.filter((_, k) => k !== i)); tocar(); }}>Quitar encuentro</button>}
              </div>
            ))}
            {falta && <p className="stats-field-error">Agrega a las personas nuevas o marca «Sin nuevos».</p>}
            {general?.nuevos != null && <p className={difiere ? 'cx-hint cx-warn' : 'cx-hint'}>El reporte general del campus informó {personas(general.nuevos)}{difiere ? ': no coincide con este registro.' : '.'}</p>}
          </section>
        );
      })}
      {editando && (agregando
        ? <OtroEncuentro semana={data.semana} hoy={data.hoy} onCancel={() => setAgregando(false)} onAdd={(nuevo) => {
            if (encuentros.some((e) => mismoEncuentro(e, nuevo))) return 'Ese encuentro ya está en la lista';
            setEncuentros((all) => unirEncuentros([], [...all, { ...nuevo, sinNuevos: false, nuevos: [] }])); setAgregando(false); tocar(); return null;
          }} />
        : <button type="button" className="cx-btn cx-btn-ghost" onClick={() => setAgregando(true)}><Plus size={17} aria-hidden="true" />Agregar otro encuentro</button>)}

      <section aria-label="Experiencia y líderes" className="cx-card">
        <h2>Experiencia</h2>
        <div className="cx-steps">
          {([['Paso 1', paso1, setPaso1, faltaPaso1], ['Paso 2', paso2, setPaso2, faltaPaso2]] as const).map(([label, value, set, falta]) => editando
            ? <Contador key={label} label={label} value={value} falta={revisado && falta} onChange={(v) => { set(v); tocar(); }} />
            : <p key={label}><span>{label}</span><strong>{value || 0}</strong></p>)}
        </div>
        {editando ? (
          <label className="cx-field" data-falta={revisado && faltaLideres}>Líderes de la semana
            <input value={lideres} maxLength={200} aria-invalid={revisado && faltaLideres} onChange={(e) => { setLideres(e.target.value); tocar(); }} placeholder="Ej: Ana y Pedro" />
            {revisado && faltaLideres && <span className="stats-field-error">Escribe quiénes lideraron.</span>}
          </label>
        ) : <p className="cx-hint">Líderes: <strong>{lideres || '—'}</strong></p>}
      </section>

      <section aria-label="Resumen de la semana" className="cx-card cx-summary">
        <div className="cx-card-head"><div><h2>Resumen</h2><p>Se suma solo con lo que ingresas</p></div><strong className="cx-count">{cuenta.nuevos}</strong></div>
        <dl className="cx-groups">{cuenta.grupos.map((g) => <div key={g.key}><dt>{g.plural}</dt><dd>{g.total}</dd></div>)}</dl>
        {cuenta.vias.length > 0 && <><h3>¿Cómo llegaron?</h3><Vias rows={cuenta.vias} total={cuenta.nuevos} /></>}
      </section>

      {editando && (
        <div className="cx-bar">
          <button type="button" disabled={ocupado} onClick={() => void enviar(false)} className="cx-btn">{guardado ? 'Guardar cambios' : 'Guardar avance'}</button>
          {!guardado && <button type="button" disabled={ocupado} onClick={() => void enviar(true)} className="cx-btn cx-btn-main">{guardar.isPending ? 'Guardando…' : 'Enviar reporte'}</button>}
        </div>
      )}
      {!editando && puede.revisar && (reporte?.estado === 'enviado' || devolviendo) && (
        <div className="cx-review">
          {devolviendo && <label className="cx-field">¿Qué hay que corregir?<textarea rows={2} maxLength={500} value={observacion} onChange={(e) => setObservacion(e.target.value)} placeholder="Ej: falta el encuentro del jueves" /></label>}
          <div className="cx-bar">
            <button type="button" className="cx-btn" disabled={ocupado} onClick={() => setDevolviendo(!devolviendo)}>{devolviendo ? 'Cancelar' : 'Devolver'}</button>
            {devolviendo
              ? <button type="button" className="cx-btn cx-btn-main" disabled={ocupado || !observacion.trim()} onClick={() => void resolver(observacion)}>Devolver al equipo</button>
              : <button type="button" className="cx-btn cx-btn-main" disabled={ocupado} onClick={() => void resolver()}>{revisar.isPending ? 'Subiendo…' : 'Subir reporte'}</button>}
          </div>
        </div>
      )}
      {!puede.nombres && <p className="cx-hint">Los nombres solo los ven el equipo de Conexión y quien aprueba sus reportes.</p>}

      {persona && (
        <PersonaDialog encuentro={`${nombreCorto(encuentros[persona.i].encuentro)} · ${fechaCorta(encuentros[persona.i].fecha)}`}
          persona={persona.j === undefined ? undefined : encuentros[persona.i].nuevos[persona.j]}
          onClose={() => setPersona(null)}
          onRemove={() => { cambiar(persona.i, { nuevos: encuentros[persona.i].nuevos.filter((_, k) => k !== persona.j) }); setPersona(null); }}
          onSave={(p, otra) => {
            const lista = encuentros[persona.i].nuevos;
            cambiar(persona.i, { sinNuevos: false, nuevos: persona.j === undefined ? [...lista, p] : lista.map((x, k) => (k === persona.j ? p : x)) });
            if (!otra) setPersona(null);
          }} />
      )}
    </>
  );
}

function Persona({ persona: p }: { persona: PersonaNueva }) {
  const grupo = GRUPOS.find((g) => g.key === p.grupo)!.label;
  return <span className="cx-person"><strong>{p.nombre ?? grupo}</strong><span>{[p.nombre && grupo, VIAS.find((v) => v.key === p.via)!.label, p.detalle].filter(Boolean).join(' · ')}</span></span>;
}

export function Vias({ rows, total }: { rows: { key: string; label: string; total: number }[]; total: number }) {
  return <ul className="cx-vias">{rows.map((v) => <li key={v.key}><span>{v.label}</span><strong>{v.total}</strong><i aria-hidden="true" style={{ width: `${(v.total / Math.max(1, total)) * 100}%` }} /></li>)}</ul>;
}

function Contador({ label, value, falta, onChange }: { label: string; value: string; falta: boolean; onChange: (v: string) => void }) {
  const n = Number(value) || 0;
  return (
    <div className="cx-counter" data-falta={falta}>
      <label>{label}<input inputMode="numeric" value={value} aria-invalid={falta} placeholder="0" maxLength={5} onFocus={(e) => e.target.select()} onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 5))} /></label>
      <button type="button" className="cx-icon" aria-label={`Restar en ${label}`} disabled={value !== '' && n === 0} onClick={() => onChange(String(Math.max(0, n - 1)))}><Minus size={18} aria-hidden="true" /></button>
      <button type="button" className="cx-icon" aria-label={`Sumar en ${label}`} onClick={() => onChange(String(n + 1))}><Plus size={18} aria-hidden="true" /></button>
      {falta && <span className="stats-field-error">Si no hubo, escribe 0.</span>}
    </div>
  );
}

function OtroEncuentro({ semana, hoy, onAdd, onCancel }: { semana: { desde: string; hasta: string }; hoy: string; onAdd: (e: { fecha: string; encuentro: string }) => string | null; onCancel: () => void }) {
  const max = semana.hasta < hoy ? semana.hasta : hoy;
  const [fecha, setFecha] = useState(max);
  const [nombre, setNombre] = useState('');
  const [error, setError] = useState<string | null>(null);
  function agregar() {
    const encuentro = nombre.replace(/\s+/g, ' ').trim();
    if (!encuentro) return setError('Escribe el nombre del encuentro');
    if (!fecha || fecha < semana.desde || fecha > max) return setError('Elige un día de esta semana que ya haya pasado');
    setError(onAdd({ fecha, encuentro }));
  }
  return (
    <section aria-label="Otro encuentro" className="cx-card">
      <h2>Otro encuentro</h2>
      <label className="cx-field">Nombre<input value={nombre} maxLength={120} onChange={(e) => setNombre(e.target.value)} placeholder="Ej: Noche de Navidad" /></label>
      <label className="cx-field">Fecha<input type="date" value={fecha} min={semana.desde} max={max} onChange={(e) => setFecha(e.target.value)} /></label>
      {error && <p role="alert" className="stats-field-error">{error}</p>}
      <div className="cx-card-actions"><button type="button" className="cx-btn cx-btn-add" onClick={agregar}>Agregar</button><button type="button" className="cx-btn" onClick={onCancel}>Cancelar</button></div>
    </section>
  );
}

function Recientes({ actual, onAbrir }: { actual?: string; onAbrir: (semana: string, campusId: number) => void }) {
  const { data = [] } = useConexionRecientes();
  const [todos, setTodos] = useState(false);
  // Primero lo que espera la revisión de esta persona.
  const otros = data.filter((r) => r.id !== actual).sort((a, b) => Number(b.porRevisar) - Number(a.porRevisar));
  if (!otros.length) return null;
  const varios = new Set(data.map((r) => r.campusId)).size > 1;
  return (
    <section aria-label="Otras semanas" className="cx-card">
      <h2>Otras semanas</h2>
      <ul className="cx-recent">
        {(todos ? otros : otros.slice(0, 5)).map((r) => (
          <li key={r.id}><button type="button" onClick={() => { onAbrir(r.semana, r.campusId); document.querySelector('main')?.scrollTo({ top: 0 }); }}>
            <span><strong>{rangoSemana(r.semana)}</strong><span>{varios && `${r.campus} · `}{personas(r.nuevos)} · Paso 1: {r.paso1}</span></span>
            <span className={`cx-pill cx-pill-${r.estado}`}>{ESTADO_CONEXION[r.estado]}</span>
          </button></li>
        ))}
      </ul>
      {otros.length > 5 && <button type="button" className="cx-btn cx-btn-ghost" onClick={() => setTodos(!todos)}>{todos ? 'Ver menos' : `Ver ${otros.length - 5} más`}</button>}
    </section>
  );
}
