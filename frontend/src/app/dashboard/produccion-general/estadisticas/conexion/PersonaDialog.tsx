'use client';

// Agregar o editar a una persona nueva: dos toques bastan (quién es y cómo llegó).

import { useEffect, useId, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { GRUPOS, VIAS, type Grupo, type PersonaNueva, type Via } from '@/lib/conexion-report';

export function PersonaDialog({ encuentro, persona, onSave, onRemove, onClose }: {
  encuentro: string;
  persona?: PersonaNueva;
  /** otra = guardar y dejar la ventana lista para la siguiente persona. */
  onSave: (persona: PersonaNueva, otra: boolean) => void;
  onRemove?: () => void;
  onClose: () => void;
}) {
  const titleId = useId();
  const panel = useRef<HTMLFormElement>(null);
  const [grupo, setGrupo] = useState<Grupo | null>(persona?.grupo ?? null);
  const [via, setVia] = useState<Via | null>(persona?.via ?? null);
  const [nombre, setNombre] = useState(persona?.nombre ?? '');
  const [detalle, setDetalle] = useState(persona?.detalle ?? '');
  const [error, setError] = useState<string | null>(null);
  const [agregadas, setAgregadas] = useState(0);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    panel.current?.focus();
    return () => { document.body.style.overflow = overflow; previous?.focus?.(); };
  }, []);

  function onKeyDown(event: React.KeyboardEvent) {
    if (event.key === 'Escape') onClose();
    if (event.key !== 'Tab' || !panel.current) return;
    const items = Array.from(panel.current.querySelectorAll<HTMLElement>('button, input'));
    const first = items[0], last = items[items.length - 1];
    if (event.shiftKey && (document.activeElement === first || document.activeElement === panel.current)) { event.preventDefault(); last?.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
  }

  function guardar(otra: boolean) {
    if (!grupo) return setError('Elige si es hombre, mujer, joven o niño');
    if (!via) return setError('Elige cómo llegó');
    if (via === 'otro' && !detalle.trim()) return setError('Escribe cómo llegó');
    onSave({ grupo, via, ...(nombre.trim() && { nombre: nombre.trim() }), ...(detalle.trim() && { detalle: detalle.trim() }) }, otra);
    if (!otra) return;
    setGrupo(null); setVia(null); setNombre(''); setDetalle(''); setError(null);
    setAgregadas((n) => n + 1);
    panel.current?.scrollTo({ top: 0 });
    panel.current?.focus();
  }

  return (
    <div className="stats-dialog-backdrop" onKeyDown={onKeyDown}>
      <form ref={panel} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} className="stats-dialog cx-sheet"
        onSubmit={(e) => { e.preventDefault(); guardar(false); }}>
        <div className="cx-sheet-head">
          <div>
            <h2 id={titleId}>{persona ? 'Editar persona' : 'Persona nueva'}</h2>
            <p role="status">{agregadas > 0 ? `${agregadas === 1 ? 'Agregada' : `${agregadas} agregadas`} · ${encuentro}` : encuentro}</p>
          </div>
          <button type="button" aria-label="Cerrar" onClick={onClose} className="cx-icon"><X size={20} aria-hidden="true" /></button>
        </div>
        <fieldset>
          <legend>¿Quién llegó?</legend>
          <div className="cx-options cx-options-2">
            {GRUPOS.map((g) => <button key={g.key} type="button" aria-pressed={grupo === g.key} onClick={() => { setGrupo(g.key); setError(null); }}>{g.label}</button>)}
          </div>
        </fieldset>
        <fieldset>
          <legend>¿Cómo llegó?</legend>
          <div className="cx-options">
            {VIAS.map((v) => <button key={v.key} type="button" aria-pressed={via === v.key} onClick={() => { setVia(v.key); setError(null); }}>{v.label}</button>)}
          </div>
        </fieldset>
        <label className="cx-field">Nombre <small>opcional</small>
          <input value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={80} autoComplete="off" autoCapitalize="words" placeholder="Solo el nombre basta" />
        </label>
        <label className="cx-field">Detalle {via !== 'otro' && <small>opcional</small>}
          <input value={detalle} onChange={(e) => setDetalle(e.target.value)} maxLength={160} autoComplete="off" placeholder={VIAS.find((v) => v.key === via)?.hint ?? 'Ej: vino con su mamá'} />
        </label>
        {error && <p role="alert" className="stats-field-error">{error}</p>}
        <div className="cx-sheet-actions">
          {persona ? <button type="button" onClick={onRemove} className="cx-btn cx-btn-danger">Quitar</button>
            : <button type="button" onClick={() => guardar(true)} className="cx-btn">Agregar y seguir</button>}
          <button type="submit" className="cx-btn cx-btn-main">{persona ? 'Guardar' : 'Agregar'}</button>
        </div>
      </form>
    </div>
  );
}
