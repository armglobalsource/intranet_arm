'use client';
// Avance de un envío: cuántos correos salieron, quién hizo clic y en qué enlace. Se actualiza solo.
import { useEffect, useState } from 'react';
import { keepPreviousData, useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { RefreshCw, X } from 'lucide-react';
import { api, apiErrorMessage } from '@/lib/api';
import m from './mailing.module.css';

type Avance = { id: string; asunto: string; estado: 'enviando' | 'detenida' | 'enviada'; total: number; enviados: number; fallidos: number; omitidos: number; pendientes: number; clics: number; entregados?: number; rebotados?: number; bloqueados?: number; spam?: number; enlaces: { url: string; personas: number; veces: number }[] };
type Persona = { id: string; email: string; nombre: string | null; estado: string; enviadoAt: string | null; error: string | null; entrega?: string | null; veces: number | null; ultimoClic: string | null; enlaces: string[] };
type Ver = 'clic' | 'sin-clic' | 'enviado' | 'entregado' | 'rebotado' | 'fallido' | 'pendiente' | 'omitido';

/** Sobre esto los proveedores empiezan a desconfiar del remitente. */
const MAX_REBOTES = 0.04;
const n = (v: number) => v.toLocaleString('es-CL');
const pct = (parte: number, total: number) => { const p = total ? (parte / total) * 100 : 0; return `${p.toLocaleString('es-CL', { maximumFractionDigits: p > 0 && p < 10 ? 1 : 0 })}%`; };
const corta = (url: string) => { const u = url.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, ''); return u.length > 60 ? `${u.slice(0, 57)}…` : u; };
/** Una respuesta inesperada queda como error del panel: no puede botar la página, que es la que va enviando. */
function exigir<T>(dato: T, lista: unknown): T { if (!Array.isArray(lista)) throw new Error('Respuesta inesperada'); return dato; }
const hora = (f: string) => new Date(f).toLocaleString('es-CL', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export function AvanceMailing({ id, enviando, alCerrar }: { id: string; enviando: boolean; alCerrar: () => void }) {
  const [ver, setVer] = useState<Ver>('clic');
  const [texto, setTexto] = useState('');
  const [q, setQ] = useState('');
  useEffect(() => { const t = setTimeout(() => setQ(texto.trim()), 350); return () => clearTimeout(t); }, [texto]);

  const avance = useQuery({ queryKey: ['mailing-avance', id], queryFn: async () => { const { data } = await api.get<Avance>(`/mailing/campanas/${id}/avance`); return exigir(data, data?.enlaces); }, refetchInterval: enviando ? 3000 : 15000 });
  const personas = useInfiniteQuery({
    queryKey: ['mailing-personas', id, ver, q], initialPageParam: 0, placeholderData: keepPreviousData, refetchInterval: 15000,
    queryFn: async ({ pageParam }) => { const { data } = await api.get<{ personas: Persona[]; hayMas: boolean }>(`/mailing/campanas/${id}/personas`, { params: { ver, desde: pageParam, ...(q ? { q } : {}) } }); return exigir(data, data?.personas); },
    getNextPageParam: (ultima, todas) => (ultima.hayMas ? todas.length * 50 : undefined),
  });
  const qc = useQueryClient();
  const [actualizando, setActualizando] = useState(false);
  async function actualizar() {
    setActualizando(true);
    try { await Promise.all([avance.refetch(), personas.refetch(), qc.invalidateQueries({ queryKey: ['mailing-campanas'] })]); }
    finally { setActualizando(false); }
  }
  const a = avance.data;
  const lista = personas.data?.pages.flatMap((p) => p.personas) ?? [];
  const entregados = a?.entregados ?? 0, rebotados = a?.rebotados ?? 0, spam = a?.spam ?? 0, bloqueados = a?.bloqueados ?? 0;
  const respondidos = entregados + rebotados + spam, noLlegaron = rebotados + bloqueados + spam;
  const vistas: [Ver, string, number][] = a ? [['clic', 'Hicieron clic', a.clics], ['sin-clic', 'Sin clic', Math.max(0, a.enviados - a.clics)], ['rebotado', 'No llegaron', noLlegaron], ['entregado', 'Entregados', entregados], ['enviado', 'Enviados', a.enviados], ['fallido', 'Con error', a.fallidos], ['pendiente', 'Por enviar', a.pendientes], ['omitido', 'Se dieron de baja', a.omitidos]] : [];
  // Con pocas respuestas el porcentaje no dice nada todavía.
  const muchosRebotes = respondidos >= 50 && rebotados / respondidos > MAX_REBOTES;
  const hechos = a ? a.total - a.pendientes : 0;

  return (
    <section className={m.card} aria-labelledby="ml-avance">
      <div className={m.cabecera}><h2 id="ml-avance">Avance{a ? `: ${a.asunto}` : ''}</h2><button type="button" className={m.cerrar} aria-label="Cerrar avance" onClick={alCerrar}><X size={18} aria-hidden="true" /></button></div>
      <div className={m.actualizar}>
        <button type="button" className={m.secondary} disabled={actualizando} onClick={() => void actualizar()}><RefreshCw size={16} aria-hidden="true" className={actualizando ? m.girando : undefined} />{actualizando ? 'Actualizando…' : 'Actualizar'}</button>
        {avance.dataUpdatedAt > 0 && <span>Datos de las {new Date(avance.dataUpdatedAt).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</span>}
      </div>
      {avance.isError && <p className={m.error} role="alert">{apiErrorMessage(avance.error, 'No se pudo cargar el avance.')}</p>}
      {!a ? !avance.isError && <p className={m.muted}>Cargando avance…</p> : <>
        <div className={m.avanceTitulo}><strong>{pct(hechos, a.total)}</strong><span>{n(hechos)} de {n(a.total)} correos procesados · {enviando ? 'enviando ahora' : a.estado === 'enviada' ? 'terminado' : a.estado === 'detenida' ? 'detenido' : 'incompleto'}</span></div>
        <div className={m.barra} role="img" aria-label={`${n(a.enviados)} enviados, ${n(a.fallidos)} con error, ${n(a.omitidos)} de baja y ${n(a.pendientes)} por enviar`}>
          {([['enviado', a.enviados], ['fallido', a.fallidos], ['omitido', a.omitidos]] as const).map(([tipo, v]) => v > 0 && <span key={tipo} data-tipo={tipo} style={{ width: `${(v / a.total) * 100}%` }} />)}
        </div>
        <dl className={m.cifras}>
          <div data-tipo="enviado"><dt>Enviados</dt><dd>{n(a.enviados)}</dd></div>
          <div data-tipo="enviado"><dt>Entregados</dt><dd>{n(entregados)}</dd></div>
          <div data-tipo="fallido"><dt>Rebotes</dt><dd>{n(rebotados)} {respondidos > 0 && <small>{pct(rebotados, respondidos)}</small>}</dd></div>
          <div data-tipo="clic"><dt>Hicieron clic</dt><dd>{n(a.clics)} <small>{pct(a.clics, a.enviados)}</small></dd></div>
          <div data-tipo="fallido"><dt>Con error</dt><dd>{n(a.fallidos)}</dd></div>
          <div data-tipo="pendiente"><dt>Por enviar</dt><dd>{n(a.pendientes)}</dd></div>
        </dl>
        {muchosRebotes && <p className={m.error} role="alert"><b>Rebota el {pct(rebotados, respondidos)} de los correos con respuesta.</b> Lo recomendable es menos de 4%: {enviando ? 'detén el envío' : 'no sigas enviando'} y revisa la lista antes de continuar.</p>}
        {spam + bloqueados > 0 && <p className={m.ayuda}>Además, {n(spam)} lo marcaron como spam y {n(bloqueados)} no salieron porque Resend los tiene bloqueados.</p>}
        {a.enviados > 0 && !respondidos && <p className={m.ayuda}>Aún no llegan avisos de entrega. Suelen tardar segundos; si no aparecen, revisa la conexión con Resend.</p>}
        {a.enlaces.length > 0 && <><h3 className={m.sub}>Clics por enlace</h3>
          <ul className={m.enlaces}>{a.enlaces.map((e) => <li key={e.url}><span title={e.url}>{corta(e.url)}</span><b>{n(e.personas)} {e.personas === 1 ? 'persona' : 'personas'}</b><i style={{ width: `${(e.personas / a.enlaces[0].personas) * 100}%` }} /></li>)}</ul></>}

        <h3 className={m.sub}>Personas</h3>
        <div className={m.chips} role="group" aria-label="Qué personas ver">{vistas.map(([v, etiqueta, cantidad]) => <button key={v} type="button" className={m.filtro} aria-pressed={ver === v} onClick={() => setVer(v)}>{etiqueta} <small>{n(cantidad)}</small></button>)}</div>
        <label className={`${m.field} ${m.buscar}`}><span>Buscar por nombre o correo</span><input type="search" maxLength={100} value={texto} onChange={(e) => setTexto(e.target.value)} /></label>
        {personas.isError && <p className={m.error} role="alert">{apiErrorMessage(personas.error, 'No se pudieron cargar las personas.')}</p>}
        {personas.isSuccess && !lista.length && <p className={m.muted}>{q ? 'Nadie coincide con la búsqueda.' : ver === 'clic' ? 'Todavía nadie ha hecho clic. Aparecerán aquí apenas lo hagan.' : 'No hay personas en este grupo.'}</p>}
        <ul className={m.personas} aria-label="Personas">{lista.map((p) => (
          <li key={p.id}><div><b>{p.nombre || p.email}</b>{p.nombre && <span>{p.email}</span>}</div>
            <div>{p.entrega === 'rebotado' || p.entrega === 'bloqueado' || p.entrega === 'spam' ? <span className={m.malo}>{p.error}</span> : p.ultimoClic ? <><span>Clic: {hora(p.ultimoClic)}{(p.veces ?? 0) > 1 ? ` · ${n(p.veces!)} veces` : ''}</span><span>{p.enlaces.map(corta).join(' · ')}</span></> : p.error ? <span>{p.error}</span> : p.enviadoAt ? <span>Enviado: {hora(p.enviadoAt)}</span> : null}</div></li>
        ))}</ul>
        {personas.hasNextPage && <button type="button" className={m.secondary} disabled={personas.isFetchingNextPage} onClick={() => void personas.fetchNextPage()}>{personas.isFetchingNextPage ? 'Cargando…' : 'Ver más'}</button>}
        <p className={m.ayuda}>«Enviados» son los que aceptó Resend; «Entregados», los que recibió el servidor de la persona, aunque pueden quedar en spam. El porcentaje de rebotes se calcula sobre los que ya tienen respuesta. Algunos antivirus abren los enlaces solos, y si alguien reenvía el correo, el clic queda a nombre de quien lo recibió primero.</p>
      </>}
    </section>
  );
}
