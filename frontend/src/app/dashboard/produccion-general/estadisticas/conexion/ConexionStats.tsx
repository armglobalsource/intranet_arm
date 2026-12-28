'use client';

// Cifras del equipo de Conexión dentro de Estadísticas. Son el mismo dato que
// «Personas nuevas» del reporte general, registrado por otro equipo: van al lado
// y nunca se suman.

import Link from 'next/link';
import { GRUPOS, VIAS, type TotalesConexion } from '@/lib/conexion-report';
import { CONEXION_HREF } from '@/lib/statistics-navigation';
import type { ResumenConexion } from '@/hooks/useConexion';
import { Vias } from './ConexionClient';
import './conexion.css';

const n = (value: number) => value.toLocaleString('es-CL');

export function ConexionPanel({ resumen, campusIds, general }: { resumen?: ResumenConexion; /** null: todos. */ campusIds: number[] | null; general: number }) {
  if (!resumen?.habilitado) return null;
  const campus = resumen.campus.filter((c) => !campusIds || campusIds.includes(c.campusId));
  const suma = (pick: (t: TotalesConexion) => number) => campus.reduce((total, c) => total + pick(c.totales), 0);
  const reportes = campus.reduce((total, c) => total + c.reportes, 0);
  const nuevos = suma((t) => t.nuevos);
  const vias = VIAS.map((v) => ({ ...v, total: suma((t) => t.vias[v.key]) })).filter((v) => v.total > 0).sort((a, b) => b.total - a.total);
  return (
    <section aria-label="Equipo de Conexión" className="cx-card">
      <div className="cx-card-head">
        <div><h2 className="text-lg font-bold">Conexión</h2><p>{reportes ? `${n(reportes)} ${reportes === 1 ? 'reporte semanal subido' : 'reportes semanales subidos'}` : 'Sin reportes subidos en este período'}</p></div>
        <Link href={CONEXION_HREF} className="cx-btn">Abrir</Link>
      </div>
      {reportes > 0 && <>
        <div className="cx-steps cx-steps-3">
          <p><span>Personas nuevas</span><strong>{n(nuevos)}</strong></p>
          <p><span>Paso 1</span><strong>{n(suma((t) => t.paso1))}</strong></p>
          <p><span>Paso 2</span><strong>{n(suma((t) => t.paso2))}</strong></p>
        </div>
        <dl className="cx-groups">{GRUPOS.map((g) => <div key={g.key}><dt>{g.plural}</dt><dd>{n(suma((t) => t.grupos[g.key]))}</dd></div>)}</dl>
        {vias.length > 0 && <div><h3 className="mb-2 text-sm font-bold">¿Cómo llegaron?</h3><Vias rows={vias} total={nuevos} /></div>}
        <p className="cx-hint">Los reportes generales informan {n(general)} personas nuevas en el mismo período. Es el mismo dato registrado por dos equipos: compáralos, no los sumes.</p>
      </>}
    </section>
  );
}

/** Línea de Conexión en la tarjeta de cada campus. */
export function ConexionCampus({ resumen, campusId }: { resumen?: ResumenConexion; campusId: number }) {
  if (!resumen?.habilitado) return null;
  const c = resumen.campus.find((x) => x.campusId === campusId);
  return (
    <p className="mt-3 rounded-xl px-3 py-2 text-xs leading-relaxed" style={{ background: '#f9f1ea', color: '#5b5048' }}>
      <strong>Conexión:</strong> {c ? `${n(c.totales.nuevos)} ${c.totales.nuevos === 1 ? 'persona nueva' : 'personas nuevas'} · Paso 1: ${n(c.totales.paso1)} · Paso 2: ${n(c.totales.paso2)}` : 'sin reportes subidos'}
    </p>
  );
}
