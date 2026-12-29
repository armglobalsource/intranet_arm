'use client';

// Asignar a una persona a un campus: el campus, qué hace ahí y guardar.

import { useId, useRef, useState } from 'react';
import { Check, X } from 'lucide-react';
import { FUNCIONES, PERFILES, type CampusTeam, type Funcion } from '@/lib/campus-access';
import { useSheet } from './useSheet';
import './conexion/conexion.css';

export interface PersonaAsignable { id: number; nombre: string; email: string; campusId: number | null; campus: string | null; funciones: Funcion[]; porRol: Funcion[]; enPausa?: boolean }

export function CampusAccessDialog({ persona, campus, ocupado, error, onSave, onRemove, onClose }: {
  persona: PersonaAsignable;
  campus: CampusTeam['campus'];
  ocupado: boolean;
  error: string | null;
  onSave: (campusId: number, funciones: Funcion[]) => void;
  onRemove: () => void;
  onClose: () => void;
}) {
  const titleId = useId();
  const panel = useRef<HTMLFormElement>(null);
  const onKeyDown = useSheet(panel, onClose);
  const [campusId, setCampusId] = useState(campus.some((c) => c.id === persona.campusId) ? String(persona.campusId) : '');
  const [funciones, setFunciones] = useState<Funcion[]>(persona.funciones);
  const [aviso, setAviso] = useState<string | null>(null);
  const [quitando, setQuitando] = useState(false);
  const nuevo = campus.find((c) => String(c.id) === campusId);
  const cambia = !!nuevo && persona.campusId != null && nuevo.id !== persona.campusId;
  const elegidas = (lista: Funcion[]) => lista.filter((f) => !persona.porRol.includes(f));
  const activas = (f: Funcion) => persona.porRol.includes(f) || funciones.includes(f);
  const toggle = (f: Funcion) => { setAviso(null); setFunciones(funciones.includes(f) ? funciones.filter((x) => x !== f) : [...funciones, f]); };

  function guardar() {
    if (!nuevo) return setAviso('Elige el campus');
    if (!funciones.length) return setAviso('Elige al menos una función');
    onSave(nuevo.id, funciones);
  }

  return (
    <div className="stats-dialog-backdrop" onKeyDown={onKeyDown}>
      <form ref={panel} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} className="stats-dialog cx-sheet" onSubmit={(e) => { e.preventDefault(); guardar(); }}>
        <div className="cx-sheet-head">
          <div className="min-w-0"><h2 id={titleId}>{persona.nombre}</h2><p className="break-words">{persona.email}</p></div>
          <button type="button" aria-label="Cerrar" onClick={onClose} className="cx-icon"><X size={20} aria-hidden="true" /></button>
        </div>
        <label className="cx-field">Campus
          <select value={campusId} onChange={(e) => { setCampusId(e.target.value); setAviso(null); }}>
            <option value="">Elige un campus</option>
            {campus.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
          </select>
        </label>
        {cambia && <p className="cx-notice cx-warn-box">Su campus cambia{persona.campus ? ` de ${persona.campus}` : ''} a {nuevo!.nombre} en toda la intranet, también en su perfil.</p>}
        {persona.enPausa && !cambia && nuevo && <p className="cx-notice cx-warn-box">Su perfil está en otro campus. Al guardar queda en {nuevo.nombre} en toda la intranet.</p>}
        <fieldset>
          <legend>¿Qué hace en el campus?</legend>
          <div className="cx-options cx-options-2">
            {PERFILES.map((p) => { const lista = elegidas(p.funciones); const igual = lista.length > 0 && lista.length === funciones.length && lista.every((f) => funciones.includes(f));
              return <button key={p.label} type="button" aria-pressed={igual} onClick={() => { setFunciones(lista); setAviso(null); }}>{p.label}</button>; })}
          </div>
        </fieldset>
        <fieldset>
          <legend>Funciones</legend>
          <div className="cx-checks">
            {FUNCIONES.map((f) => { const fija = persona.porRol.includes(f.key); return (
              <label key={f.key} data-on={activas(f.key)}>
                <input type="checkbox" checked={activas(f.key)} disabled={fija} onChange={() => toggle(f.key)} />
                <span className="cx-check" aria-hidden="true"><Check size={15} /></span>
                <span><strong>{f.label}</strong><small>{fija ? 'Ya la tiene por su rol.' : f.hint}</small></span>
              </label>); })}
          </div>
        </fieldset>
        {funciones.length > 0 && FUNCIONES.every((f) => !activas(f.key) || f.key === 'registrar' || f.key === 'conexion') && <p className="cx-hint">Si no tiene otros permisos, al entrar verá solo su formulario, sin el resto del menú.</p>}
        {((activas('registrar') && activas('aprobar')) || (activas('conexion') && activas('aprobarConexion'))) && <p className="cx-hint">Podrá aprobar los reportes que registre: nadie más los revisará.</p>}
        {(aviso || error) && <p role="alert" className="stats-field-error">{aviso ?? error}</p>}
        <div className="cx-sheet-actions">
          {quitando ? <><button type="button" className="cx-btn" onClick={() => setQuitando(false)}>Cancelar</button><button type="button" disabled={ocupado} onClick={onRemove} className="cx-btn cx-btn-danger">Sí, quitar todo</button></>
            : <>{persona.funciones.length > 0 ? <button type="button" onClick={() => setQuitando(true)} className="cx-btn cx-btn-danger">Quitar</button> : <button type="button" onClick={onClose} className="cx-btn">Cancelar</button>}
              <button type="submit" disabled={ocupado} className="cx-btn cx-btn-main">{ocupado ? 'Guardando…' : 'Guardar'}</button></>}
        </div>
      </form>
    </div>
  );
}
