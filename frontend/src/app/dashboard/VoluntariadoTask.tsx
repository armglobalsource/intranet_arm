'use client';

import Link from 'next/link';
import { useVoluntariosInicio } from '@/hooks/useVoluntarios';

/** Tarjeta de «Mis pendientes» para quien está en un equipo de voluntarios. */
export function VoluntariadoTask() {
  const { data } = useVoluntariosInicio();
  if (!data?.equipos.length && !data?.porResponder) return null;
  const n = data.porResponder;
  return (
    <article className="rounded-2xl border border-[#e3e0de] bg-white p-5">
      <h3 className="text-base font-semibold text-[#242221]">Mi servicio</h3>
      <p className="mt-1 text-sm text-[#6c6864]">{data.equipos.map((e) => e.nombre).join(', ')}</p>
      <p className={`my-4 text-sm ${n ? 'text-amber-800' : 'text-emerald-800'}`}>{n ? `${n} ${n === 1 ? 'convocatoria espera' : 'convocatorias esperan'} tu respuesta.` : 'No tienes convocatorias por responder.'}</p>
      <Link href="/dashboard/voluntarios?vista=servicio" className="dashboard-action">{n ? 'Responder' : 'Marcar cuándo puedo servir'} →</Link>
    </article>
  );
}
