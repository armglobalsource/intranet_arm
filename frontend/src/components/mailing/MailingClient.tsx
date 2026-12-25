'use client';
// Mailing: correo (HTML) → a quién → prueba → envío por tandas, con historial.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Send, Upload, Users } from 'lucide-react';
import { api, apiErrorMessage } from '@/lib/api';
import { useAuthStore } from '@/lib/store/auth.store';
import { useRequirePermission } from '@/hooks/useRequirePermission';
import { camposDe, completar, enlaceValido, imagenesPendientes, leerSeleccion, nombreImagen, publicarImagenes } from './mailing-archivos';
import { AvanceMailing } from './AvanceMailing';
import { ConexionRebotes } from './ConexionRebotes';
import m from './mailing.module.css';

type Audiencia = { wix: string[]; gp: string[]; paises: string[] };
/** Los envíos a un grupo especial (el staff, por ejemplo) traen su descripción en «etiqueta». */
type AudienciaGuardada = Partial<Audiencia> & { etiqueta?: string };
type Conteo = { total: number; wix: number; gp: number; bajas: number; rebotes?: number; cargados: boolean; paises: { pais: string; total: number }[] };
type Campana = { id: string; asunto: string; remitente: string; audiencia: AudienciaGuardada; total: number; enviados: number; fallidos: number; omitidos: number; clics?: number; entregados?: number; rebotados?: number; estado: 'enviando' | 'detenida' | 'enviada'; createdAt: string; creadoPor: string | null };
type Tanda = { estado: Campana['estado']; enviados: number; fallidos: number; omitidos: number; total: number; pausa: 'espera' | 'cuota' | null };
type Nota = { tono: 'ok' | 'error'; texto: string };

const GRUPOS = [
  { fuente: 'wix' as const, titulo: 'Wix (sitio ARM Global)', origenes: { contactos: 'Contactos del sitio', eventos: 'Invitados a eventos', formularios: 'Formularios', oracion: 'Peticiones de oración' } as Record<string, string> },
  { fuente: 'gp' as const, titulo: 'Grupos Pequeños', origenes: { participante: 'Participantes', lider: 'Líderes', coordinador: 'Coordinadores' } as Record<string, string> },
];
// Peticiones de oración parte sin marcar: esas personas escribieron por algo personal, no por novedades.
const INICIAL: Audiencia = { wix: ['contactos', 'eventos', 'formularios'], gp: ['participante', 'lider', 'coordinador'], paises: ['Chile'] };
const ESTADOS = { enviando: 'Incompleto', detenida: 'Detenido', enviada: 'Enviado' };
/** Envíos que se listan antes de pedir ver todos. */
const VISIBLES = 6;
const fecha = (f: string) => new Date(f).toLocaleString('es-CL', { dateStyle: 'medium', timeStyle: 'short' });
/** A quién fue un envío, para distinguir los que llevan el mismo asunto. */
function describir(a: AudienciaGuardada | null | undefined) {
  if (a?.etiqueta) return a.etiqueta;
  const grupos = [a?.wix?.length ? 'Wix' : '', a?.gp?.length ? 'Grupos Pequeños' : ''].filter(Boolean).join(' y '), paises = a?.paises ?? [];
  return [grupos, paises.length > 3 ? `${paises.length} países` : paises.join(', ')].filter(Boolean).join(' · ');
}
const n = (v: number) => v.toLocaleString('es-CL');
const alternar = (lista: string[], v: string) => (lista.includes(v) ? lista.filter((x) => x !== v) : [...lista, v]);
const MAX_HTML = 90_000;
const sitio = (url: string) => (/youtu\.?be/i.test(url) ? 'YouTube' : /instagram\./i.test(url) ? 'Instagram' : url.replace(/^https?:\/\/(www\.)?/i, '').split(/[/?#]/)[0] || 'Enlace');
const nombreMarca = (marca: string) => { const t = marca.slice(1, -1).replace(/^\S+\s*/, '').toLowerCase(); return t ? t[0].toUpperCase() + t.slice(1) : marca; };
const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function MailingClient() {
  const permitido = useRequirePermission('mailing:send');
  return permitido ? <Mailing /> : null;
}

function Mailing() {
  const qc = useQueryClient();
  const miCorreo = useAuthStore((s) => s.user?.email ?? '');
  const [correo, setCorreo] = useState({ asunto: '', remitente: 'ARM Global', html: '' });
  const [audiencia, setAudiencia] = useState<Audiencia>(INICIAL);
  const [para, setPara] = useState(miCorreo);
  const [ocupado, setOcupado] = useState<'' | 'archivo' | 'prueba' | 'crear'>('');
  // Lo escrito en «Enlaces y datos»: dirección o marca original → valor nuevo.
  const [valores, setValores] = useState<Record<string, string>>({});
  const [confirmando, setConfirmando] = useState(false);
  const [nota, setNota] = useState<Nota | null>(null);
  const [archivo, setArchivo] = useState<Nota | null>(null);
  const [envio, setEnvio] = useState<{ id: string; hechos: number; total: number; fallidos: number; espera: boolean } | null>(null);
  const [abierto, setAbierto] = useState<string | null>(null);
  const [todos, setTodos] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const detener = useRef(false);
  const montado = useRef(true);
  useEffect(() => { montado.current = true; return () => { montado.current = false; }; }, []);

  const elegible = audiencia.wix.length + audiencia.gp.length > 0;
  const conteo = useQuery({ queryKey: ['mailing-audiencia', audiencia], enabled: elegible, placeholderData: (previo: Conteo | undefined) => previo, queryFn: async () => (await api.post<Conteo>('/mailing/audiencia', { audiencia })).data });
  const historial = useQuery({ queryKey: ['mailing-campanas'], queryFn: async () => (await api.get<Campana[]>('/mailing/campanas')).data, refetchInterval: 30000 });
  // Sin elegir ninguno se muestra el último.
  const elegido = abierto ?? historial.data?.[0]?.id ?? null;
  const campana = historial.data?.find((c) => c.id === elegido);
  function elegir(id: string) {
    setAbierto(id);
    // En pantallas angostas el panel queda debajo de la lista: hay que llevar a la persona hasta él.
    if (window.matchMedia('(max-width: 1100px)').matches) requestAnimationFrame(() => panel.current?.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }));
  }
  const total = elegible && audiencia.paises.length && !conteo.isPlaceholderData && !conteo.isError ? conteo.data?.total ?? null : null;
  // El país elegido se mantiene visible aunque quede en cero con los filtros actuales.
  const paises = useMemo(() => {
    const lista = conteo.data?.paises ?? [];
    return [...lista, ...audiencia.paises.filter((p) => !lista.some((x) => x.pais === p)).map((pais) => ({ pais, total: 0 }))];
  }, [conteo.data, audiencia.paises]);
  const campos = useMemo(() => camposDe(correo.html), [correo.html]);
  const htmlFinal = useMemo(() => completar(correo.html, valores), [correo.html, valores]);
  const sinImagen = useMemo(() => Array.from(new Set(imagenesPendientes(correo.html).map(nombreImagen))), [correo.html]);
  const sinCompletar = useMemo(() => camposDe(htmlFinal).marcas, [htmlFinal]);
  const enlaceMalo = campos.enlaces.some(({ url }) => valores[url] !== undefined && !enlaceValido(valores[url]));
  const vistaPrevia = useMemo(() => htmlFinal.replace(/\{\{\s*nombre\s*\}\}/gi, 'María González').replace(/\{\{\s*email\s*\}\}/gi, 'maria@ejemplo.cl'), [htmlFinal]);
  const listo = !!correo.asunto.trim() && !!correo.remitente.trim() && correo.html.trim().length >= 50 && !sinImagen.length && !enlaceMalo && ocupado !== 'archivo';

  // Evita cerrar la pestaña a mitad del envío sin querer (igual se puede retomar después).
  useEffect(() => {
    if (!envio) return;
    const aviso = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', aviso);
    return () => window.removeEventListener('beforeunload', aviso);
  }, [envio]);

  function cambiar(cambio: Partial<typeof correo>) { setCorreo((c) => ({ ...c, ...cambio })); setConfirmando(false); }
  function completarDato(clave: string, valor: string) { setValores((v) => ({ ...v, [clave]: valor })); setConfirmando(false); }
  function filtrar(cambio: Partial<Audiencia>) { setAudiencia((a) => ({ ...a, ...cambio })); setConfirmando(false); }

  /** HTML, ZIP o imágenes sueltas: publica las imágenes y deja el correo apuntando a ellas. */
  async function leerArchivos(files: File[]) {
    if (!files.length) return;
    setOcupado('archivo'); setNota(null); setArchivo(null); setConfirmando(false);
    try {
      const { html: nuevo, imagenes } = await leerSeleccion(files);
      const origen = nuevo ?? correo.html;
      if (!origen.trim()) throw new Error('Sube primero el HTML del correo, o el ZIP que trae el HTML con sus imágenes.');
      const { html, subidas } = await publicarImagenes(origen, imagenes);
      if (new Blob([html]).size > MAX_HTML) throw new Error('El HTML pesa más de 90 KB sin contar las imágenes, y Gmail corta los correos tan largos.');
      if (!nuevo && !subidas) throw new Error('El correo no usa ninguna imagen con ese nombre.');
      const titulo = /<title>([^<]{3,150})<\/title>/i.exec(html)?.[1].trim();
      cambiar({ html, ...(nuevo && !correo.asunto && titulo ? { asunto: titulo } : {}) });
      if (nuevo) setValores({});
      setArchivo({ tono: 'ok', texto: subidas ? `Correo cargado con ${subidas === 1 ? '1 imagen' : `${subidas} imágenes`}.` : 'Correo cargado.' });
    } catch (e) { setArchivo({ tono: 'error', texto: apiErrorMessage(e, e instanceof Error && e.message ? e.message : 'No se pudo leer el archivo.') }); }
    finally { setOcupado(''); }
  }

  async function probar() {
    setOcupado('prueba'); setNota(null);
    try { const { data } = await api.post<{ message: string }>('/mailing/prueba', { ...correo, html: htmlFinal, para }); setNota({ tono: 'ok', texto: data.message }); }
    catch (e) { setNota({ tono: 'error', texto: apiErrorMessage(e, 'No se pudo enviar la prueba.') }); }
    finally { setOcupado(''); }
  }

  /** Pide una tanda tras otra hasta terminar, detener o quedar sin cuota. */
  async function enviarTandas(id: string, totalInicial: number, hechos = 0) {
    detener.current = false;
    setAbierto(id);
    void qc.invalidateQueries({ queryKey: ['mailing-campanas'] });
    setEnvio({ id, hechos, total: totalInicial, fallidos: 0, espera: false });
    try {
      while (montado.current) {
        if (detener.current) { await api.post(`/mailing/campanas/${id}/detener`); setNota({ tono: 'ok', texto: 'Envío detenido. Puedes retomarlo desde el historial.' }); break; }
        const { data: t } = await api.post<Tanda>(`/mailing/campanas/${id}/tanda`);
        if (!montado.current) return;
        setEnvio({ id, hechos: t.enviados + t.fallidos + t.omitidos, total: t.total, fallidos: t.fallidos, espera: t.pausa === 'espera' });
        if (t.estado === 'enviada') { setNota({ tono: 'ok', texto: `Mailing enviado a ${n(t.enviados)} correos${t.fallidos ? `; ${n(t.fallidos)} con error` : ''}.` }); break; }
        if (t.estado === 'detenida') { setNota({ tono: 'ok', texto: 'El envío está detenido.' }); break; }
        if (t.pausa === 'cuota') { setNota({ tono: 'error', texto: `Se alcanzó el límite de envíos del plan de correo (Resend). Salieron ${n(t.enviados)} de ${n(t.total)}; retómalo desde el historial cuando se renueve o se amplíe el plan.` }); break; }
        for (let s = 0; s < (t.pausa ? 20 : 1) && !detener.current; s++) await esperar(t.pausa ? 1000 : 300);
      }
    } catch (e) { setNota({ tono: 'error', texto: `${apiErrorMessage(e, 'Se cortó el envío.')} Puedes retomarlo desde el historial.` }); }
    finally { if (montado.current) setEnvio(null); for (const clave of ['mailing-campanas', 'mailing-avance', 'mailing-personas']) void qc.invalidateQueries({ queryKey: [clave] }); }
  }

  async function enviar() {
    if (!total) return;
    setOcupado('crear'); setNota(null);
    try {
      const { data } = await api.post<{ id: string; total: number }>('/mailing/campanas', { ...correo, html: htmlFinal, audiencia, totalEsperado: total });
      setConfirmando(false); setOcupado('');
      await enviarTandas(data.id, data.total);
    } catch (e) { setNota({ tono: 'error', texto: apiErrorMessage(e, 'No se pudo crear el envío.') }); void conteo.refetch(); }
    finally { setOcupado(''); }
  }

  async function retomar(c: Campana) {
    setNota(null);
    try { if (c.estado === 'detenida') await api.post(`/mailing/campanas/${c.id}/retomar`); }
    catch (e) { setNota({ tono: 'error', texto: apiErrorMessage(e, 'No se pudo retomar.') }); return; }
    await enviarTandas(c.id, c.total, c.enviados + c.fallidos + c.omitidos);
  }

  const casilla = (marcada: boolean, etiqueta: string, alCambiar: () => void, cantidad?: number) => (
    <label key={etiqueta} className={m.chip}><input type="checkbox" checked={marcada} disabled={!!envio} onChange={alCambiar} /><span>{etiqueta}</span>{cantidad != null && <small>{n(cantidad)}</small>}</label>
  );

  return (
    <div className={m.workspace}>
      <header className={m.header}><div className={m.eyebrow}>ARM Global · Comunidad</div><h1>Mailing</h1><p className={m.muted}>Correos masivos a los contactos de Wix y Grupos Pequeños. Cada correo lleva su enlace para dejar de recibirlos.</p></header>
      {conteo.isError && <p className={m.error} role="alert">{apiErrorMessage(conteo.error, 'No se pudieron contar los contactos.')} <button type="button" className={m.enlace} onClick={() => void conteo.refetch()}>Reintentar</button></p>}
      {conteo.data?.cargados === false && <p className={m.aviso}>Todavía no hay contactos cargados. Cuando se importen los de Wix y Grupos Pequeños aparecerán aquí.</p>}

      <ConexionRebotes />

      <div className={m.two}>
        <section className={m.card} aria-labelledby="ml-correo">
          <h2 id="ml-correo">1. El correo</h2>
          <label className={m.field}><span>Asunto</span><input maxLength={150} value={correo.asunto} onChange={(e) => cambiar({ asunto: e.target.value })} placeholder="Ej.: Te esperamos este domingo" /></label>
          <label className={m.field}><span>Nombre del remitente</span><input maxLength={80} value={correo.remitente} onChange={(e) => cambiar({ remitente: e.target.value })} /></label>
          <div className={m.field}><label htmlFor="ml-html">HTML del correo</label>
            <textarea id="ml-html" rows={9} spellCheck={false} className={m.codigo} value={correo.html} onChange={(e) => cambiar({ html: e.target.value })} placeholder="Pega aquí el HTML o sube el archivo" />
            <small>Escribe <code>{'{{nombre}}'}</code> donde quieras el nombre de cada persona.</small></div>
          <label className={m.subir}><Upload size={16} aria-hidden="true" />{ocupado === 'archivo' ? 'Subiendo…' : 'Subir ZIP, HTML o imágenes'}<input type="file" multiple disabled={ocupado !== ''} accept=".zip,.html,.htm,.jpg,.jpeg,.png,.gif,.webp" onChange={(e) => { void leerArchivos(Array.from(e.target.files ?? [])); e.target.value = ''; }} /></label>
          <p className={m.ayuda}>Si el correo tiene imágenes, sube el ZIP completo (el HTML con su carpeta de imágenes).</p>
          {archivo && <p className={archivo.tono === 'ok' ? m.ok : m.error} role={archivo.tono === 'ok' ? 'status' : 'alert'}>{archivo.texto}</p>}
          {sinImagen.length > 0 && <p className={m.aviso}>Faltan imágenes: <b>{sinImagen.join(', ')}</b>. Súbelas con el mismo botón; si no, nadie las verá.</p>}
          {campos.marcas.length + campos.enlaces.length > 0 && (
            <fieldset className={m.grupo}><legend>Enlaces y datos del correo</legend>
              {campos.marcas.map((marca) => <label key={marca} className={m.field}><span>{nombreMarca(marca)}</span><input maxLength={200} value={valores[marca] ?? ''} placeholder={`Reemplaza ${marca}`} onChange={(e) => completarDato(marca, e.target.value)} /></label>)}
              {campos.enlaces.map(({ url, veces }) => {
                const malo = valores[url] !== undefined && !enlaceValido(valores[url]);
                return <label key={url} className={m.field}><span>Enlace de {sitio(url)}{veces > 1 ? ` (aparece ${veces} veces)` : ''}</span><input inputMode="url" maxLength={1000} aria-invalid={malo} value={valores[url] ?? url} onChange={(e) => completarDato(url, e.target.value)} />{malo && <small className={m.malo}>Escribe una dirección web válida, como https://youtu.be/…</small>}</label>;
              })}
            </fieldset>
          )}
        </section>
        <section className={`${m.card} ${m.previa}`} aria-labelledby="ml-vista">
          <h2 id="ml-vista">Vista previa</h2>
          {correo.html.trim() ? <iframe title="Vista previa del correo" sandbox="" srcDoc={vistaPrevia} className={m.vista} /> : <div className={m.vistaVacia}>Aquí verás el correo tal como llegará.</div>}
        </section>
      </div>

      <section className={m.card} aria-labelledby="ml-quien">
        <h2 id="ml-quien">2. A quién</h2>
        <div className={m.two}>
          {GRUPOS.map(({ fuente, titulo, origenes }) => (
            <fieldset key={fuente} className={m.grupo}><legend>{titulo}</legend>
              <div className={m.chips}>{Object.entries(origenes).map(([id, etiqueta]) => casilla(audiencia[fuente].includes(id), etiqueta, () => filtrar({ [fuente]: alternar(audiencia[fuente], id) })))}</div></fieldset>
          ))}
        </div>
        <fieldset className={m.grupo}><legend>Países</legend>
          <div className={m.chips}>{paises.map(({ pais, total: t }) => casilla(audiencia.paises.includes(pais), pais, () => filtrar({ paises: alternar(audiencia.paises, pais) }), t))}</div>
          {paises.length > 1 && <div className={m.atajos}><button type="button" className={m.enlace} disabled={!!envio} onClick={() => filtrar({ paises: paises.map((p) => p.pais) })}>Todos</button><button type="button" className={m.enlace} disabled={!!envio} onClick={() => filtrar({ paises: ['Chile'] })}>Solo Chile</button></div>}
        </fieldset>
        <div className={m.total} aria-live="polite"><Users size={18} aria-hidden="true" />
          {!elegible ? <p>Elige al menos un grupo de contactos.</p> : !audiencia.paises.length ? <p>Elige al menos un país.</p> : total == null ? <p>{conteo.isError ? 'Sin conteo.' : 'Contando correos…'}</p>
            : <p><strong>{n(total)} correos</strong> sin repetidos.<small>Wix {n(conteo.data!.wix)} · Grupos Pequeños {n(conteo.data!.gp)} (hay personas en ambos){conteo.data!.bajas ? ` · ${n(conteo.data!.bajas)} pidieron no recibir más` : ''}{conteo.data!.rebotes ? ` · ${n(conteo.data!.rebotes)} excluidos porque su correo rebotó` : ''}</small></p>}
        </div>
      </section>

      <section className={m.card} aria-labelledby="ml-enviar">
        <h2 id="ml-enviar">3. Probar y enviar</h2>
        {nota && <p className={nota.tono === 'ok' ? m.ok : m.error} role={nota.tono === 'ok' ? 'status' : 'alert'}>{nota.texto}</p>}
        {!envio && sinCompletar.length > 0 && <p className={m.aviso}>Antes de enviar, completa <b>{sinCompletar.join(', ')}</b> en «Enlaces y datos del correo». La prueba sí la puedes mandar.</p>}
        {envio ? (
          <div className={m.progreso}>
            <p role="status">{envio.espera ? 'En pausa por unos segundos; sigue solo.' : 'Enviando…'} <b>{n(envio.hechos)} de {n(envio.total)}</b>{envio.fallidos ? ` · ${n(envio.fallidos)} con error` : ''}</p>
            <progress max={Math.max(1, envio.total)} value={envio.hechos} aria-label="Avance del envío" />
            <div className={m.actions}><small>Deja esta página abierta hasta que termine.</small><button type="button" className={m.secondary} onClick={() => { detener.current = true; }}>Detener</button></div>
          </div>
        ) : confirmando ? (
          <div className={m.confirm} role="group" aria-label="Confirmar envío">
            <p>¿Enviar «{correo.asunto}» a <b>{total == null ? '…' : n(total)} correos</b> ({audiencia.paises.length > 4 ? `${audiencia.paises.length} países` : audiencia.paises.join(', ')})? No se puede deshacer.</p>
            <div className={m.actions}><button type="button" className={m.secondary} onClick={() => setConfirmando(false)}>Revisar</button><button type="button" className={m.primary} disabled={!total || !listo || sinCompletar.length > 0 || ocupado !== ''} onClick={() => void enviar()}><Send size={15} aria-hidden="true" />{ocupado === 'crear' ? 'Preparando…' : 'Sí, enviar ahora'}</button></div>
          </div>
        ) : (
          <div className={m.enviar}>
            <label className={m.field}><span>Enviar prueba a</span><input type="email" value={para} onChange={(e) => setPara(e.target.value)} /></label>
            <button type="button" className={m.secondary} disabled={!listo || !para.trim() || ocupado !== ''} onClick={() => void probar()}>{ocupado === 'prueba' ? 'Enviando prueba…' : 'Enviar prueba'}</button>
            <button type="button" className={m.primary} disabled={!listo || !total || sinCompletar.length > 0 || ocupado !== ''} onClick={() => { setNota(null); setConfirmando(true); }}>Revisar y enviar</button>
          </div>
        )}
      </section>

      <div className={m.resultados}>
        <section className={m.card} aria-labelledby="ml-historial">
          <h2 id="ml-historial">Historial</h2>
          {historial.isError && <p className={m.error} role="alert">{apiErrorMessage(historial.error, 'No se pudo cargar el historial.')}</p>}
          {historial.data?.length === 0 && <p className={m.muted}>Aún no se han enviado mailings.</p>}
          {!!historial.data?.length && <p className={m.ayuda}>Elige un envío para ver cómo le fue.</p>}
          <ul className={m.historial}>{historial.data?.slice(0, todos ? undefined : VISIBLES).map((c) => (
            <li key={c.id}>
              <button type="button" className={m.fila} aria-pressed={elegido === c.id} onClick={() => elegir(c.id)}>
                <b>{c.asunto}</b>
                {describir(c.audiencia) && <span className={m.audiencia}>{describir(c.audiencia)}</span>}
                <span>{fecha(c.createdAt)}{c.creadoPor ? ` · ${c.creadoPor}` : ''}</span>
                <span>{n(c.enviados)} de {n(c.total)} enviados{c.fallidos ? ` · ${n(c.fallidos)} con error` : ''}{c.omitidos ? ` · ${n(c.omitidos)} se dieron de baja antes` : ''}</span>
                <span>{n(c.entregados ?? 0)} entregados · {n(c.rebotados ?? 0)} {c.rebotados === 1 ? 'rebote' : 'rebotes'} · {n(c.clics ?? 0)} hicieron clic</span>
              </button>
              {(c.estado !== 'enviada' || envio?.id === c.id) && <div className={m.pendiente}><span className={m.badge} data-estado={c.estado}>{envio?.id === c.id ? 'Enviando' : ESTADOS[c.estado]}</span>
                {!envio && <button type="button" className={m.secondary} onClick={() => void retomar(c)}>Retomar envío</button>}</div>}
            </li>
          ))}</ul>
          {(historial.data?.length ?? 0) > VISIBLES && <button type="button" className={m.enlace} onClick={() => setTodos(!todos)}>{todos ? 'Ver solo los últimos' : `Ver los ${n(historial.data!.length)} envíos`}</button>}
        </section>
        {elegido && <div ref={panel} className={m.panel}><AvanceMailing key={elegido} id={elegido} enviando={envio?.id === elegido} detalle={campana ? [describir(campana.audiencia), fecha(campana.createdAt)].filter(Boolean).join(' · ') : ''} /></div>}
      </div>
    </div>
  );
}
