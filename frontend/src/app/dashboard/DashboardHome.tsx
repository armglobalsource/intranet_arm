'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useReporterMode } from '@/hooks/useReporterMode';
import { DashboardClient } from './DashboardClient';

/** Inicio. El voluntario que solo reporta entra directo a su formulario. */
export function DashboardHome() {
  const router = useRouter();
  const { simple, ready, links } = useReporterMode();
  const destino = simple && ready ? links[0]?.href : undefined;
  useEffect(() => { if (destino) router.replace(destino); }, [destino, router]);
  if (simple || !ready) return <p role="status" className="p-4 text-sm text-[#6c6864]">Abriendo tu reporte…</p>;
  return <DashboardClient />;
}
