'use client';

import { useState } from 'react';
import { ArrowLeft, Bell, Check, ChevronLeft, ChevronRight } from 'lucide-react';
import { apiErrorMessage } from '@/lib/api';
import { rangoSemana, sumarDias } from '@/lib/conexion-report';
import { alternar, asignacionesDe, diaCorto, estaEn, iguales, nombreDeSemana, ordenEn, turnosDe, type Planilla } from '@/lib/voluntarios';
import { useGuardarConvocatoria, usePedirDisponibilidad, usePlanilla, useSemanaCampus } from '@/hooks/useVoluntarios';
import s from './voluntarios.module.css';

const ESTADO = { borrador: 'En preparación', publicada: 'Publicada' } as const;
const personas = (n: number) => `${n} ${n === 1 ? 'persona' : 'personas'}`;

export function ConvocatoriaView({ campusId, semana, hoy, equipoId, onSemana, onEquipo, onEquipos }: {
  campusId: number; semana: string; hoy: string; equipoId: string | null;
  onSemana: (lunes: string) => void; onEquipo: (id: string | null) => void; onEquipos: () => void;
}) {
  const [conCambios, setConCambios] = useState(false);
  const { data, isError, error, refetch } = useSemanaCampus(campusId, semana, !equipoId);
  const salir = (accion: () => void) => { if (!conCambios || window.confirm('Hay cambios sin guardar. ¿Salir igual?')) { setConCambios(false); accion(); } };
  const navegar = (
    <div className={s.week}>
      <button type="button" aria-label="Semana anterior" className={s.icon} onClick={() => salir(() => onSemana(sumarDias(semana, -7)))}><ChevronLeft size={20} aria-hidden="true" /></button>
      <span aria-live="polite"><strong>{nombreDeSemana(semana, hoy)}</strong><span>{rangoSemana(semana)}</span></span>
      <button type="button" aria-label="Semana siguiente" className={s.icon} onClick={() => salir(() => onSemana(sumarDias(semana, 7)))}><ChevronRight size={20} aria-hidden="true" /></button>
    </div>
  );
  if (equipoId) return <>
    <button type="button" className={`${s.link} ${s.volver}`} onClick={() => salir(() => onEquipo(null))}><ArrowLeft size={16} aria-hidden="true" />Todos los equipos</button>
    {navegar}<PlanillaEquipo equipoId={equipoId} semana={semana} onCambios={setConCambios} />
  </>;

  return (
    <>
      {navegar}
      {isError ? <section className={s.card}><p role="alert">{apiErrorMessage(error, 'No pudimos cargar la semana.')}</p><button type="button" className={s.btn} onClick={() => void refetch()}>Reintentar</button></section>
        : !data ? <p role="status" className={s.muted}>Cargando la semana…</p>
        : !data.equipos.length ? <section className={`${s.card} ${s.empty}`}><h2>Todavía no hay equipos en {data.campus.nombre}</h2><p className={s.muted}>Crea los equipos y asigna a sus líderes para empezar a convocar.</p><button type="button" className={`${s.btn} ${s.btnMain}`} onClick={onEquipos}>Ir a Equipos</button></section>
        : <>
          {!data.campus.conHorarios && <p className={s.warn}>{data.campus.nombre} no tiene horarios de encuentros. Agrégalos en Configuración → Campus para poder convocar.</p>}
          <ul className={s.grid} aria-label="Equipos de la semana">
            {data.equipos.map((e) => (
              <li key={e.id}>
                <button type="button" className={s.equipoCard} onClick={() => onEquipo(e.id)}>
                  <span className={s.fila}><strong>{e.nombre}</strong><span className={`${s.pill} ${e.estado === 'publicada' ? s.pillOk : e.estado ? s.pillWarn : ''}`}>{e.estado ? ESTADO[e.estado] : 'Sin convocatoria'}</span></span>
                  <span className={s.muted}>{e.sirven ? `Sirven ${e.sirven} de ${personas(e.personas)}` : `${personas(e.personas)} en el equipo`}</span>
                  {e.estado === 'publicada' && <span className={s.cuentas}>
                    <span><b>{e.confirmados}</b> confirmados</span><span><b>{e.pendientes}</b> por responder</span><span data-alerta={e.rechazados > 0}><b>{e.rechazados}</b> no pueden</span>
                  </span>}
                </button>
              </li>
            ))}
          </ul>
          {data.equipos.some((e) => e.estado === 'publicada') && <p className={s.muted}>Los confirmados, por responder y no pueden cuentan turnos: una persona puede tener más de uno en la semana.</p>}
        </>}
    </>
  );
}

function PlanillaEquipo({ equipoId, semana, onCambios }: { equipoId: string; semana: string; onCambios: (v: boolean) => void }) {
  const { data, isError, error, refetch } = usePlanilla(equipoId, semana);
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
  if (isError) return <section className={s.card}><p role="alert">{apiErrorMessage(error, 'No pudimos cargar el equipo.')}</p><button type="button" className={s.btn} onClick={() => void refetch()}>Reintentar</button></section>;
  if (!data) return <p role="status" className={s.muted}>Cargando el equipo…</p>;
  // Al guardar cambia la versión y el formulario parte de lo guardado. Pedir disponibilidad la deja en 0: conserva lo marcado.
  return <Editor key={`${equipoId}|${semana}|${data.convocatoria?.version ?? 0}`} data={data} aviso={aviso} setAviso={setAviso} onCambios={onCambios} recargar={() => void refetch()} />;
}

function Editor({ data, aviso, setAviso, onCambios, recargar }: {
  data: Planilla; aviso: { ok: boolean; texto: string } | null; setAviso: (a: { ok: boolean; texto: string } | null) => void; onCambios: (v: boolean) => void; recargar: () => void;
}) {
  const { equipo, encuentros, convocatoria: c, puede, hoy } = data;
  const guardados = turnosDe(data);
  const [turnos, setTurnos] = useState(guardados);
  const [mensaje, setMensaje] = useState(c?.mensaje ?? '');
  const pedir = usePedirDisponibilidad(equipo.id), guardar = useGuardarConvocatoria(equipo.id);
  const publicada = c?.estado === 'publicada', ocupado = pedir.isPending || guardar.isPending;
  const cambios = !iguales(turnos, guardados) || mensaje !== (c?.mensaje ?? '');
  const futuros = encuentros.filter((e) => e.fecha >= hoy);
  const faltan = data.personas.filter((p) => p.rol && futuros.some((e) => p.disponibilidad[e.id] === undefined && !p.asignaciones[e.id])).length;
  const editable = puede.editar && futuros.length > 0;

  function marcar(personaId: number, encuentroId: string) {
    const next = alternar(turnos, personaId, encuentroId);
    setTurnos(next); setAviso(null); onCambios(!iguales(next, guardados) || mensaje !== (c?.mensaje ?? ''));
  }
  async function enviar(publicar: boolean) {
    setAviso(null);
    try {
      await guardar.mutateAsync({ semana: data.semana.desde, mensaje, asignaciones: asignacionesDe(data, turnos), publicar, version: c?.version ?? null });
      onCambios(false);
      setAviso({ ok: true, texto: publicada ? 'Cambios guardados. Avisamos a quienes cambiaron.' : publicar ? 'Convocatoria publicada. Avisamos a los convocados.' : 'Borrador guardado. Los voluntarios todavía no lo ven.' });
    } catch (err) { setAviso({ ok: false, texto: apiErrorMessage(err, 'No se pudo guardar la convocatoria') }); }
  }
  async function preguntar() {
    setAviso(null);
    try { const r = await pedir.mutateAsync(data.semana.desde); setAviso({ ok: true, texto: `Avisamos a ${personas(r.avisados)} para que ${r.avisados === 1 ? 'responda' : 'respondan'}.` }); }
    catch (err) { setAviso({ ok: false, texto: apiErrorMessage(err, 'No se pudo enviar el aviso') }); }
  }

  return (
    <>
      <section className={s.card} aria-label={equipo.nombre}>
        <div className={s.fila}><h2>{equipo.nombre}</h2><span className={`${s.pill} ${publicada ? s.pillOk : c ? s.pillWarn : ''}`}>{c ? ESTADO[c.estado] : 'Sin convocatoria'}</span></div>
        {editable && data.personas.length > 0 && (faltan > 0 ? (
          <div className={s.pedir}>
            <p className={s.muted}>{personas(faltan)} sin responder su disponibilidad.</p>
            <button type="button" className={s.btn} disabled={ocupado} onClick={() => void preguntar()}><Bell size={16} aria-hidden="true" />{c?.pedida ? 'Recordar' : 'Pedir disponibilidad'}</button>
          </div>
        ) : <p className={s.muted}>Todos respondieron su disponibilidad.</p>)}
        {!data.personas.length && <p className={s.muted}>Este equipo todavía no tiene personas. El administrador del campus las asigna en Equipos.</p>}
        {!encuentros.length && <p className={s.warn}>{data.campus.nombre} no tiene horarios de encuentros. Agrégalos en Configuración → Campus para poder convocar.</p>}
      </section>
      {data.personas.length > 0 && (
        <div className={s.grid}>
          {encuentros.map((e) => {
            const gente = ordenEn(data, e.id), paso = e.fecha < hoy, bloqueado = !puede.editar || paso;
            const sirven = gente.filter((p) => estaEn(turnos, p.id, e.id) && p.asignaciones[e.id]?.estado !== 'rechazado').length;
            return (
              <section key={e.id} className={s.card} aria-label={`${e.etiqueta}, ${diaCorto(e.fecha)}`}>
                <div className={s.fila}><div><h3>{e.etiqueta}</h3><p className={s.muted}>{diaCorto(e.fecha)} · {e.horas}{paso ? ' · Ya pasó' : ''}</p></div><span className={s.cuenta} aria-label={`Sirven ${sirven}`}>{sirven}</span></div>
                <ul className={s.checks}>
                  {gente.map((p) => {
                    const dentro = estaEn(turnos, p.id, e.id), turno = p.asignaciones[e.id], puedeIr = p.disponibilidad[e.id];
                    const fijo = bloqueado || (puedeIr === false && !dentro);
                    const [texto, tono] = turno && dentro
                      ? turno.estado === 'confirmado' ? ['Confirmó', 'ok'] : turno.estado === 'rechazado' ? [`No puede${turno.motivo ? `: ${turno.motivo}` : ''}`, 'mal'] : [publicada ? 'Por responder' : puedeIr ? 'Puede' : 'Elegido', publicada ? 'medio' : 'ok']
                      : puedeIr === true ? ['Puede', 'ok'] : puedeIr === false ? ['No puede', 'mal'] : ['Sin respuesta', ''];
                    return (
                      <li key={p.id}>
                        <label data-on={dentro} data-fijo={fijo}>
                          <input type="checkbox" checked={dentro} disabled={fijo || ocupado} onChange={() => marcar(p.id, e.id)} />
                          <span className={s.check} aria-hidden="true"><Check size={14} /></span>
                          <span className={s.quien}><strong>{p.nombre}</strong><span data-tono={tono}>{texto}{p.rol === 'lider' ? ' · Líder' : p.rol ? '' : ' · Ya no está en el equipo'}</span>{p.otros[e.id] && <span data-tono="medio">También sirve en {p.otros[e.id]}</span>}</span>
                        </label>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </div>
      )}
      {aviso && <p role={aviso.ok ? 'status' : 'alert'} className={aviso.ok ? s.ok : s.bad}>{aviso.texto}{!aviso.ok && <button type="button" className={s.link} onClick={() => { setAviso(null); recargar(); }}>Volver a cargar</button>}</p>}
      {editable && data.personas.length > 0 && (
        <div className={s.barra}>
          <label className={s.field}><span className={s.solo}>Mensaje para los convocados</span>
            <input value={mensaje} maxLength={300} placeholder="Mensaje para los convocados (opcional)" onChange={(e) => { setMensaje(e.target.value); onCambios(!iguales(turnos, guardados) || e.target.value !== (c?.mensaje ?? '')); }} />
          </label>
          <div className={s.acciones}>
            {publicada ? <button type="button" className={`${s.btn} ${s.btnMain}`} disabled={ocupado || !cambios} onClick={() => void enviar(true)}>{guardar.isPending ? 'Guardando…' : 'Guardar y avisar'}</button>
              : <><button type="button" className={s.btn} disabled={ocupado || !cambios} onClick={() => void enviar(false)}>Guardar borrador</button>
                <button type="button" className={`${s.btn} ${s.btnMain}`} disabled={ocupado || !turnos.size} onClick={() => void enviar(true)}>{guardar.isPending ? 'Guardando…' : 'Publicar y avisar'}</button></>}
          </div>
        </div>
      )}
      {!puede.editar && c && c.mensaje && <p className={s.muted}>Mensaje para los convocados: {c.mensaje}</p>}
    </>
  );
}
