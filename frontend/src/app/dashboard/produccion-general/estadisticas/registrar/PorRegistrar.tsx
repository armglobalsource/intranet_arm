'use client';

import { useState } from 'react';
import { ChevronRight } from 'lucide-react';
import type { EncuentroPendiente } from '@/hooks/useRegistrosEncuentros';

const VISIBLES = 3;
const dia = (fecha: string) => new Date(`${fecha}T12:00:00`).toLocaleDateString('es-CL', { weekday: 'long', day: 'numeric', month: 'long' });

/** Lo primero que ve el voluntario: los encuentros de su campus que faltan. Al tocar uno, el formulario queda listo. */
export function PorRegistrar({ pendientes, cargando, error, elegido, onRetry, onElegir }: {
  pendientes: EncuentroPendiente[]; cargando: boolean; error: boolean; elegido: string; onRetry: () => void; onElegir: (p: EncuentroPendiente) => void;
}) {
  const [todos, setTodos] = useState(false);
  // Primero lo más reciente: es lo que el voluntario viene a registrar.
  const lista = [...pendientes].sort((a, b) => b.fecha.localeCompare(a.fecha) || b.hora.localeCompare(a.hora));
  if (cargando) return <p role="status" className="px-1 text-sm text-slate-600">Buscando encuentros por registrar…</p>;
  if (error) return <p role="alert" className="px-1 text-sm text-slate-700">No pudimos revisar qué falta. Puedes registrar igual. <button type="button" onClick={onRetry} className="min-h-[44px] font-semibold underline">Reintentar</button></p>;
  if (!lista.length) return <p className="rounded-2xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-900">Tu campus está al día. Si hubo otro encuentro, regístralo aquí abajo.</p>;
  return (
    <section aria-labelledby="por-registrar" className="rounded-2xl border border-slate-200 bg-white p-4">
      <h2 id="por-registrar" className="text-base font-bold text-slate-900">{lista.length === 1 ? 'Falta 1 encuentro' : `Faltan ${lista.length} encuentros`}</h2>
      <p className="mt-0.5 text-sm text-slate-600">Toca el que vas a registrar.</p>
      <ul className="-mx-2 mt-2 divide-y divide-slate-100">
        {(todos ? lista : lista.slice(0, VISIBLES)).map((p) => {
          const activo = elegido === `${p.fecha}|${p.encuentro}`;
          return (
            <li key={`${p.fecha}-${p.hora}-${p.encuentro}`}>
              <button type="button" aria-pressed={activo} onClick={() => onElegir(p)} className={`flex min-h-[56px] w-full items-center gap-3 rounded-lg px-2 py-2 text-left ${activo ? 'bg-emerald-50' : ''}`}>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-slate-900">{p.encuentro}</span>
                  <span className="block text-sm text-slate-600 first-letter:uppercase">{dia(p.fecha)}</span>
                </span>
                <ChevronRight size={18} aria-hidden="true" className="shrink-0 text-slate-400" />
              </button>
            </li>
          );
        })}
      </ul>
      {lista.length > VISIBLES && <button type="button" onClick={() => setTodos(!todos)} aria-expanded={todos} className="mt-1 min-h-[44px] w-full text-sm font-semibold text-emerald-800">{todos ? 'Ver menos' : `Ver los ${lista.length}`}</button>}
    </section>
  );
}
