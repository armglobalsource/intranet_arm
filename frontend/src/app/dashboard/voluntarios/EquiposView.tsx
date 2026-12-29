'use client';

import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Pencil, Phone, Plus, Search, UserPlus, X } from 'lucide-react';
import { apiErrorMessage } from '@/lib/api';
import { candidatos, SIRVE, type CampusVoluntarios, type EquipoVoluntarios, type FiltroPersonas, type PersonaEquipo, type RolEquipo } from '@/lib/voluntarios';
import { useBuscarResponsable, useCampusVoluntarios, useGuardarEquipo, useMiembro, useNombrarResponsable, usePersonasCampus } from '@/hooks/useVoluntarios';
import { useSheet } from '../produccion-general/estadisticas/useSheet';
import s from './voluntarios.module.css';

type Hoja = { tipo: 'personas'; equipoId: string } | { tipo: 'equipo'; equipo?: EquipoVoluntarios } | { tipo: 'responsable' } | { tipo: 'miembro'; equipo: EquipoVoluntarios; persona: PersonaEquipo; rol: RolEquipo } | null;

export function EquiposView({ campusId }: { campusId: number }) {
  const { data, isError, error, refetch } = useCampusVoluntarios(campusId);
  const [hoja, setHoja] = useState<Hoja>(null);
  if (isError) return <section className={s.card}><p role="alert">{apiErrorMessage(error, 'No pudimos cargar los equipos.')}</p><button type="button" className={s.btn} onClick={() => void refetch()}>Reintentar</button></section>;
  if (!data) return <p role="status" className={s.muted}>Cargando los equipos…</p>;
  const { puede, equipos, sinEquipo } = data;
  const area = (key: string | null) => data.areas.find((a) => a.key === key)?.label ?? null;
  const cerrar = () => setHoja(null);

  return (
    <>
      <Responsables data={data} onNombrar={() => setHoja({ tipo: 'responsable' })} />
      {sinEquipo && sinEquipo.total > 0 && equipos.length > 0 && (
        <section className={`${s.card} ${s.fila}`} aria-label="Personas sin equipo">
          <p><strong>{sinEquipo.total} {sinEquipo.total === 1 ? 'persona registrada sin equipo' : 'personas registradas sin equipo'}.</strong><span className={s.muted}>{sinEquipo.interesados ? ` ${sinEquipo.interesados} ${sinEquipo.interesados === 1 ? 'dijo que sirve o le interesa servir' : 'dijeron que sirven o les interesa servir'}.` : ' Ninguna ha informado si sirve.'}</span></p>
          <button type="button" className={s.btn} onClick={() => setHoja({ tipo: 'personas', equipoId: equipos[0].id })}><UserPlus size={17} aria-hidden="true" />Asignar</button>
        </section>
      )}
      <div className={s.fila}><h2>Equipos{equipos.length ? ` · ${equipos.length}` : ''}</h2>{puede.administrar && <button type="button" className={`${s.btn} ${s.btnMain}`} onClick={() => setHoja({ tipo: 'equipo' })}><Plus size={17} aria-hidden="true" />Nuevo equipo</button>}</div>
      {!equipos.length && <section className={`${s.card} ${s.empty}`}><h3>Todavía no hay equipos</h3><p className={s.muted}>{puede.administrar ? 'Crea el primero, por ejemplo Servicio o Kids, y asígnale un líder y sus voluntarios.' : 'El administrador del campus crea los equipos.'}</p></section>}
      <div className={s.grid}>
        {equipos.map((e) => (
          <section key={e.id} className={s.card} aria-label={e.nombre}>
            <div className={s.fila}>
              <div><h3>{e.nombre}</h3>{area(e.area) && area(e.area) !== e.nombre && <p className={s.muted}>{area(e.area)}</p>}</div>
              {puede.administrar && <button type="button" className={s.icon} aria-label={`Editar ${e.nombre}`} onClick={() => setHoja({ tipo: 'equipo', equipo: e })}><Pencil size={17} aria-hidden="true" /></button>}
            </div>
            {!e.lideres.some((p) => p.vigente) && <p className={s.warn}>Falta asignar un líder.</p>}
            {([['lider', 'Líderes', e.lideres], ['voluntario', 'Voluntarios', e.voluntarios]] as const).map(([rol, titulo, lista]) => lista.length > 0 && (
              <div key={rol}>
                <h4>{titulo} · {lista.length}</h4>
                <ul className={s.lista}>
                  {lista.map((p) => (
                    <li key={p.id} className={s.fila}>
                      <span className={s.quien}><strong>{p.nombre}</strong>{!p.vigente && <span data-tono="medio">Cambió de campus o su cuenta no está activa</span>}</span>
                      <span className={s.derecha}>
                        {p.telefono && <a className={s.icon} href={`tel:${p.telefono.replace(/[^\d+]/g, '')}`} aria-label={`Llamar a ${p.nombre}`}><Phone size={16} aria-hidden="true" /></a>}
                        {puede.administrar && <button type="button" className={s.link} aria-label={`Cambiar a ${p.nombre} en ${e.nombre}`} onClick={() => setHoja({ tipo: 'miembro', equipo: e, persona: p, rol })}>Cambiar</button>}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
            {!e.lideres.length && !e.voluntarios.length && <p className={s.muted}>Sin personas asignadas.</p>}
            {puede.administrar && <button type="button" className={s.btn} onClick={() => setHoja({ tipo: 'personas', equipoId: e.id })}><UserPlus size={17} aria-hidden="true" />Agregar personas</button>}
          </section>
        ))}
      </div>
      {hoja?.tipo === 'personas' && <PersonasSheet data={data} equipoInicial={hoja.equipoId} onClose={cerrar} />}
      {hoja?.tipo === 'equipo' && <EquipoSheet data={data} equipo={hoja.equipo} onClose={cerrar} />}
      {hoja?.tipo === 'responsable' && <ResponsableSheet data={data} onClose={cerrar} />}
      {hoja?.tipo === 'miembro' && <MiembroSheet {...hoja} onClose={cerrar} />}
    </>
  );
}

function Responsables({ data, onNombrar }: { data: CampusVoluntarios; onNombrar: () => void }) {
  const nombrar = useNombrarResponsable(data.campus.id);
  const [quitar, setQuitar] = useState<{ id: number; tipo: 'admin' | 'pastor' } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const grupos = [['admin', 'Administradores de campus', data.responsables.admins], ['pastor', 'Pastores de campus', data.responsables.pastores]] as const;
  return (
    <section className={s.card} aria-label="Responsables del campus">
      <div className={s.fila}><h2>Responsables del campus</h2>{data.puede.nombrarResponsables && <button type="button" className={s.btn} onClick={onNombrar}><UserPlus size={17} aria-hidden="true" />Nombrar</button>}</div>
      <div className={s.dos}>
        {grupos.map(([tipo, titulo, lista]) => (
          <div key={tipo}>
            <h4>{titulo}</h4>
            {!lista.length && <p className={s.muted}>Sin asignar.</p>}
            <ul className={s.lista}>
              {lista.map((p) => (
                <li key={p.id} className={s.fila}>
                  <span className={s.quien}><strong>{p.nombre}</strong></span>
                  {data.puede.nombrarResponsables && (quitar?.id === p.id && quitar.tipo === tipo ? (
                    <span className={s.derecha}><button type="button" className={s.link} onClick={() => setQuitar(null)}>Cancelar</button>
                      <button type="button" className={`${s.link} ${s.peligro}`} disabled={nombrar.isPending} onClick={() => { setError(null); nombrar.mutate({ personaId: p.id, tipo, activo: false }, { onSuccess: () => setQuitar(null), onError: (err) => setError(apiErrorMessage(err, 'No se pudo quitar')) }); }}>Sí, quitar</button></span>
                  ) : <button type="button" className={s.link} aria-label={`Quitar a ${p.nombre} de ${titulo}`} onClick={() => setQuitar({ id: p.id, tipo })}>Quitar</button>)}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      {error && <p role="alert" className={s.bad}>{error}</p>}
    </section>
  );
}

function Sheet({ titulo, children, onClose, onSubmit }: { titulo: string; children: ReactNode; onClose: () => void; onSubmit?: () => void }) {
  const id = useId(), panel = useRef<HTMLFormElement>(null), onKeyDown = useSheet(panel, onClose);
  // Al guardar, el botón usado se desactiva o desaparece: sin esto el foco sale de la ventana y Escape deja de cerrarla.
  useEffect(() => {
    const activo = document.activeElement;
    if (!activo || activo === document.body || activo.matches(':disabled')) panel.current?.focus({ preventScroll: true });
  });
  return (
    <div className={s.fondo} onKeyDown={onKeyDown} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <form ref={panel} role="dialog" aria-modal="true" aria-labelledby={id} tabIndex={-1} className={s.sheet} onSubmit={(e) => { e.preventDefault(); onSubmit?.(); }}>
        <div className={s.fila}><h2 id={id}>{titulo}</h2><button type="button" className={s.icon} aria-label="Cerrar" onClick={onClose}><X size={19} aria-hidden="true" /></button></div>
        {children}
      </form>
    </div>
  );
}

const FILTROS: { id: FiltroPersonas; label: string }[] = [{ id: 'interesados', label: 'Sirven o les interesa' }, { id: 'sinEquipo', label: 'Sin equipo' }, { id: 'todas', label: 'Todas' }];

function PersonasSheet({ data, equipoInicial, onClose }: { data: CampusVoluntarios; equipoInicial: string; onClose: () => void }) {
  const [equipoId, setEquipoId] = useState(equipoInicial);
  const [q, setQ] = useState('');
  const [filtro, setFiltro] = useState<FiltroPersonas>(data.sinEquipo?.interesados ? 'interesados' : 'sinEquipo');
  const [sinCampus, setSinCampus] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const personas = usePersonasCampus(data.campus.id, sinCampus), miembro = useMiembro();
  const equipo = data.equipos.find((e) => e.id === equipoId) ?? data.equipos[0];
  const lista = personas.data ? candidatos(personas.data, { q, filtro, area: data.areas.find((a) => a.key === equipo.area)?.label ?? equipo.nombre }) : null;
  async function agregar(personaId: number, rol: RolEquipo) {
    setError(null);
    try { await miembro.mutateAsync({ equipoId: equipo.id, personaId, rol }); } catch (err) { setError(apiErrorMessage(err, 'No se pudo asignar')); }
  }
  return (
    <Sheet titulo="Agregar personas" onClose={onClose}>
      <label className={s.field}>Equipo<select value={equipo.id} onChange={(e) => setEquipoId(e.target.value)}>{data.equipos.map((e) => <option key={e.id} value={e.id}>{e.nombre}</option>)}</select></label>
      <label className={`${s.field} ${s.buscar}`}><span className={s.solo}>Buscar persona</span><Search size={16} aria-hidden="true" /><input value={q} placeholder="Buscar por nombre o correo" onChange={(e) => setQ(e.target.value)} /></label>
      {!q.trim() && <div className={s.opciones} role="group" aria-label="Filtrar personas">{FILTROS.map((f) => <button key={f.id} type="button" aria-pressed={filtro === f.id} onClick={() => setFiltro(f.id)}>{f.label}</button>)}</div>}
      {data.nivel === 'total' && <label className={s.casilla}><input type="checkbox" checked={sinCampus} onChange={(e) => { setSinCampus(e.target.checked); if (e.target.checked) setFiltro('todas'); }} />Mostrar personas sin campus. Al asignarlas quedan en {data.campus.nombre}.</label>}
      {error && <p role="alert" className={s.bad}>{error}</p>}
      {personas.isError ? <p role="alert" className={s.bad}>{apiErrorMessage(personas.error, 'No pudimos cargar a las personas.')}</p>
        : !lista ? <p role="status" className={s.muted}>Cargando personas…</p>
        : !lista.length ? <p className={s.muted}>{q.trim() ? `No encontramos a «${q.trim()}» ${sinCampus ? 'entre las personas sin campus' : `en ${data.campus.nombre}`}.` : 'No hay personas en esta lista. Prueba con «Todas».'}</p>
        : <ul className={`${s.lista} ${s.scroll}`} aria-label="Personas">
          {lista.map((p) => {
            const rol = p.equipos.find((e) => e.id === equipo.id)?.rol, otros = p.equipos.filter((e) => e.id !== equipo.id);
            return (
              <li key={p.id} className={s.candidato}>
                <span className={s.quien}><strong>{p.nombre}</strong>
                  <span>{[p.sirve && SIRVE[p.sirve], p.areas.join(', ')].filter(Boolean).join(' · ') || 'No ha informado si sirve'}</span>
                  {otros.length > 0 && <span data-tono="medio">Ya está en {otros.map((e) => e.nombre).join(', ')}</span>}
                </span>
                {rol ? <span className={`${s.pill} ${s.pillOk}`}>{rol === 'lider' ? 'Líder' : 'Voluntario'}</span>
                  : <span className={s.derecha}>
                    <button type="button" className={s.btnChico} disabled={miembro.isPending} aria-label={`Agregar a ${p.nombre} como líder`} onClick={() => void agregar(p.id, 'lider')}>Líder</button>
                    <button type="button" className={`${s.btnChico} ${s.btnMain}`} disabled={miembro.isPending} aria-label={`Agregar a ${p.nombre} como voluntario`} onClick={() => void agregar(p.id, 'voluntario')}>Voluntario</button>
                  </span>}
              </li>
            );
          })}
        </ul>}
      <button type="button" className={s.btn} onClick={onClose}>Listo</button>
    </Sheet>
  );
}

function EquipoSheet({ data, equipo, onClose }: { data: CampusVoluntarios; equipo?: EquipoVoluntarios; onClose: () => void }) {
  const guardar = useGuardarEquipo(data.campus.id);
  const [nombre, setNombre] = useState(equipo?.nombre ?? '');
  const [area, setArea] = useState(equipo?.area ?? '');
  const [archivando, setArchivando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function enviar(activo?: false) {
    if (activo === undefined && nombre.trim().length < 2) return setError('Escribe el nombre del equipo');
    setError(null);
    try { await guardar.mutateAsync(activo === false ? { id: equipo!.id, activo } : { id: equipo?.id, nombre: nombre.trim(), area: area || null }); onClose(); }
    catch (err) { setError(apiErrorMessage(err, 'No se pudo guardar el equipo')); }
  }
  return (
    <Sheet titulo={equipo ? 'Editar equipo' : 'Nuevo equipo'} onClose={onClose} onSubmit={() => void enviar()}>
      <label className={s.field}>Área
        <select value={area} onChange={(e) => { const a = data.areas.find((x) => x.key === e.target.value); if (a && (!nombre.trim() || data.areas.some((x) => x.label === nombre))) setNombre(a.label); setArea(e.target.value); }}>
          <option value="">Sin área</option>{data.areas.map((a) => <option key={a.key} value={a.key}>{a.label}</option>)}
        </select>
      </label>
      <label className={s.field}>Nombre<input value={nombre} maxLength={80} onChange={(e) => setNombre(e.target.value)} /></label>
      {error && <p role="alert" className={s.bad}>{error}</p>}
      {archivando ? <>
        <p className={s.warn}>El equipo deja de aparecer y sus convocatorias pendientes se cancelan para los voluntarios. Lo ya servido se conserva.</p>
        <div className={s.acciones}><button type="button" className={s.btn} onClick={() => setArchivando(false)}>Cancelar</button><button type="button" className={`${s.btn} ${s.peligro}`} disabled={guardar.isPending} onClick={() => void enviar(false)}>Sí, archivar</button></div>
      </> : <div className={s.acciones}>
        {equipo ? <button type="button" className={`${s.btn} ${s.peligro}`} onClick={() => setArchivando(true)}>Archivar</button> : <button type="button" className={s.btn} onClick={onClose}>Cancelar</button>}
        <button type="submit" className={`${s.btn} ${s.btnMain}`} disabled={guardar.isPending}>{guardar.isPending ? 'Guardando…' : equipo ? 'Guardar' : 'Crear equipo'}</button>
      </div>}
    </Sheet>
  );
}

function MiembroSheet({ equipo, persona, rol, onClose }: { equipo: EquipoVoluntarios; persona: PersonaEquipo; rol: RolEquipo; onClose: () => void }) {
  const miembro = useMiembro();
  const [quitando, setQuitando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function cambiar(nuevo: RolEquipo | null) {
    setError(null);
    try { await miembro.mutateAsync({ equipoId: equipo.id, personaId: persona.id, rol: nuevo }); onClose(); } catch (err) { setError(apiErrorMessage(err, 'No se pudo guardar')); }
  }
  return (
    <Sheet titulo={persona.nombre} onClose={onClose}>
      <p className={s.muted}>{rol === 'lider' ? 'Lidera' : 'Es voluntario en'} {equipo.nombre}.{persona.email ? ` ${persona.email}` : ''}</p>
      {error && <p role="alert" className={s.bad}>{error}</p>}
      {quitando ? <>
        <p className={s.warn}>Sale del equipo y de sus próximas convocatorias.</p>
        <div className={s.acciones}><button type="button" className={s.btn} onClick={() => setQuitando(false)}>Cancelar</button><button type="button" className={`${s.btn} ${s.peligro}`} disabled={miembro.isPending} onClick={() => void cambiar(null)}>Sí, quitar</button></div>
      </> : <div className={s.acciones}>
        <button type="button" className={`${s.btn} ${s.peligro}`} onClick={() => setQuitando(true)}>Quitar del equipo</button>
        {persona.vigente && <button type="button" className={`${s.btn} ${s.btnMain}`} disabled={miembro.isPending} onClick={() => void cambiar(rol === 'lider' ? 'voluntario' : 'lider')}>{rol === 'lider' ? 'Pasar a voluntario' : 'Hacer líder'}</button>}
      </div>}
    </Sheet>
  );
}

function ResponsableSheet({ data, onClose }: { data: CampusVoluntarios; onClose: () => void }) {
  const [q, setQ] = useState('');
  const [term, setTerm] = useState('');
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { const t = setTimeout(() => setTerm(q.trim()), 300); return () => clearTimeout(t); }, [q]);
  const busqueda = useBuscarResponsable(term), nombrar = useNombrarResponsable(data.campus.id);
  const { admins, pastores } = data.responsables;
  async function dar(personaId: number, tipo: 'admin' | 'pastor') {
    setError(null);
    try { await nombrar.mutateAsync({ personaId, tipo, activo: true }); } catch (err) { setError(apiErrorMessage(err, 'No se pudo nombrar')); }
  }
  return (
    <Sheet titulo={`Nombrar en ${data.campus.nombre}`} onClose={onClose}>
      <p className={s.muted}>El administrador crea equipos, asigna líderes y voluntarios, y también aprueba los reportes de encuentros y de Conexión del campus. El pastor consulta los equipos y quién sirve.</p>
      <label className={`${s.field} ${s.buscar}`}><span className={s.solo}>Buscar persona</span><Search size={16} aria-hidden="true" /><input value={q} placeholder="Nombre o correo (mínimo 2 letras)" onChange={(e) => setQ(e.target.value)} /></label>
      {error && <p role="alert" className={s.bad}>{error}</p>}
      {term.length >= 2 && (busqueda.isError ? <p role="alert" className={s.bad}>{apiErrorMessage(busqueda.error, 'No se pudo buscar')}</p>
        : !busqueda.data ? <p role="status" className={s.muted}>Buscando…</p>
        : !busqueda.data.length ? <p className={s.muted}>No encontramos cuentas activas con «{term}».</p>
        : <ul className={`${s.lista} ${s.scroll}`} aria-label="Resultados">
          {busqueda.data.map((p) => (
            <li key={p.id} className={s.candidato}>
              <span className={s.quien}><strong>{p.nombre}</strong><span>{p.email}</span><span>{p.campus ?? 'Sin campus'}</span></span>
              <span className={s.derecha}>
                {([['pastor', 'Pastor', pastores], ['admin', 'Administrador', admins]] as const).map(([tipo, label, lista]) => lista.some((x) => x.id === p.id)
                  ? <span key={tipo} className={`${s.pill} ${s.pillOk}`}>{label}</span>
                  : <button key={tipo} type="button" className={s.btnChico} disabled={nombrar.isPending} aria-label={`Nombrar a ${p.nombre} como ${label.toLowerCase()}`} onClick={() => void dar(p.id, tipo)}>{label}</button>)}
              </span>
            </li>
          ))}
        </ul>)}
      <button type="button" className={s.btn} onClick={onClose}>Listo</button>
    </Sheet>
  );
}
