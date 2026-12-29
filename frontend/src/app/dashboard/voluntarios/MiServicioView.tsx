'use client';

import { useState } from 'react';
import { Check, X } from 'lucide-react';
import { apiErrorMessage } from '@/lib/api';
import { rangoSemana } from '@/lib/conexion-report';
import { diaCorto, nombreDeSemana, type Convocado, type Encuentro } from '@/lib/voluntarios';
import { useGuardarDisponibilidad, useMiServicio, useResponderConvocatoria } from '@/hooks/useVoluntarios';
import s from './voluntarios.module.css';

export function MiServicioView() {
  const { data, isError, error, refetch } = useMiServicio();
  const guardar = useGuardarDisponibilidad();
  const [aviso, setAviso] = useState<string | null>(null);
  if (isError) return <section className={s.card}><p role="alert">{apiErrorMessage(error, 'No pudimos cargar tu servicio.')}</p><button type="button" className={s.btn} onClick={() => void refetch()}>Reintentar</button></section>;
  if (!data) return <p role="status" className={s.muted}>Cargando tu servicio…</p>;
  if (!data.equipos.length && !data.convocatorias.length) return (
    <section className={`${s.card} ${s.empty}`}><h2>Todavía no estás en un equipo</h2><p className={s.muted}>El administrador de tu campus asigna los equipos. Cuando te sume, aquí verás tus convocatorias y podrás marcar cuándo puedes servir.</p></section>
  );

  async function marcar(encuentros: Encuentro[], disponible: boolean) {
    setAviso(null);
    try { await guardar.mutateAsync(encuentros.map(({ fecha, clave }) => ({ fecha, clave, disponible }))); }
    catch (err) { setAviso(apiErrorMessage(err, 'No se pudo guardar tu disponibilidad')); }
  }
  const convocado = (id: string) => data.convocatorias.find((c) => c.encuentroId === id && c.estado !== 'rechazado');

  return (
    <>
      <p className={s.chips}>{data.equipos.map((e) => <span key={e.id} className={s.pill}>{e.nombre}{e.rol === 'lider' ? ' · Líder' : ''}</span>)}</p>
      <section className={s.card} aria-labelledby="mis-convocatorias">
        <h2 id="mis-convocatorias">Mis convocatorias</h2>
        {data.convocatorias.length ? <ul className={s.lista}>{data.convocatorias.map((c) => <Turno key={c.id} turno={c} />)}</ul>
          : <p className={s.muted}>No tienes convocatorias por ahora. Marca tu disponibilidad para que tu líder te considere.</p>}
      </section>
      {!!data.equipos.length && (
        <section className={s.card} aria-labelledby="mi-disponibilidad">
          <div><h2 id="mi-disponibilidad">¿Cuándo puedes servir?</h2><p className={s.muted}>Se guarda al marcar. Tu líder lo ve al preparar la semana.</p></div>
          {aviso && <p role="alert" className={s.bad}>{aviso}</p>}
          {!data.semanas.length && <p className={s.muted}>{data.campus?.nombre ?? 'Tu campus'} todavía no tiene horarios de encuentros cargados.</p>}
          {data.semanas.map((w) => {
            const libres = w.encuentros.filter((e) => !convocado(e.id));
            return (
              <section key={w.desde} className={s.semana} aria-label={`${nombreDeSemana(w.desde, data.hoy)}, ${rangoSemana(w.desde)}`}>
                <div className={s.semanaHead}>
                  <h3>{nombreDeSemana(w.desde, data.hoy)} <span>{rangoSemana(w.desde)}</span></h3>
                  {libres.length > 1 && libres.some((e) => data.disponibilidad[e.id] !== true) && <button type="button" className={s.link} disabled={guardar.isPending} onClick={() => void marcar(libres, true)}>Puedo en todos</button>}
                </div>
                <ul className={s.lista}>
                  {w.encuentros.map((e) => {
                    const ya = convocado(e.id), valor = data.disponibilidad[e.id];
                    return (
                      <li key={e.id} className={s.fila}>
                        <span className={s.quien}><strong>{e.etiqueta}</strong><span>{diaCorto(e.fecha)} · {e.horas}</span></span>
                        {ya ? <span className={`${s.pill} ${s.pillOk}`}>Convocado en {ya.equipo}</span>
                          : <span role="group" aria-label={`${e.etiqueta}, ${diaCorto(e.fecha)}`} className={s.puedo}>
                              <button type="button" aria-pressed={valor === true} disabled={guardar.isPending} onClick={() => void marcar([e], true)}>Puedo</button>
                              <button type="button" aria-pressed={valor === false} disabled={guardar.isPending} onClick={() => void marcar([e], false)}>No puedo</button>
                            </span>}
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </section>
      )}
    </>
  );
}

function Turno({ turno: t }: { turno: Convocado }) {
  const responder = useResponderConvocatoria();
  const [rechazando, setRechazando] = useState(false);
  const [cambiando, setCambiando] = useState(false);
  const [motivo, setMotivo] = useState('');
  const [error, setError] = useState<string | null>(null);
  async function enviar(confirma: boolean) {
    setError(null);
    try { await responder.mutateAsync({ ids: [t.id], confirma, ...(confirma || !motivo.trim() ? {} : { motivo: motivo.trim() }) }); setRechazando(false); setCambiando(false); setMotivo(''); }
    catch (err) { setError(apiErrorMessage(err, 'No se pudo enviar tu respuesta')); }
  }
  const abierto = t.estado === 'pendiente' || cambiando;
  return (
    <li className={s.turno}>
      <div className={s.fila}>
        <span className={s.quien}><strong>{t.etiqueta} · {diaCorto(t.fecha)}</strong><span>{t.equipo} · {t.horas}</span>{t.mensaje && <span className={s.mensaje}>{t.mensaje}</span>}</span>
        {!abierto && <span className={s.derecha}>
          <span className={`${s.pill} ${t.estado === 'confirmado' ? s.pillOk : s.pillBad}`}>{t.estado === 'confirmado' ? 'Confirmaste' : 'No puedes'}</span>
          <button type="button" className={s.link} onClick={() => setCambiando(true)} aria-label={`Cambiar respuesta de ${t.etiqueta}, ${diaCorto(t.fecha)}`}>Cambiar</button>
        </span>}
      </div>
      {error && <p role="alert" className={s.bad}>{error}</p>}
      {abierto && (rechazando ? (
        <form className={s.rechazo} onSubmit={(e) => { e.preventDefault(); void enviar(false); }}>
          <label className={s.field}>Motivo (opcional)<input autoFocus value={motivo} maxLength={200} onChange={(e) => setMotivo(e.target.value)} /></label>
          <div className={s.acciones}><button type="button" className={s.btn} onClick={() => setRechazando(false)}>Volver</button><button type="submit" className={`${s.btn} ${s.btnMain}`} disabled={responder.isPending}>Avisar que no puedo</button></div>
        </form>
      ) : (
        <div className={s.acciones}>
          <button type="button" className={s.btn} disabled={responder.isPending} onClick={() => setRechazando(true)}><X size={17} aria-hidden="true" />No puedo</button>
          <button type="button" className={`${s.btn} ${s.btnMain}`} disabled={responder.isPending} onClick={() => void enviar(true)}><Check size={17} aria-hidden="true" />Confirmo</button>
        </div>
      ))}
    </li>
  );
}
