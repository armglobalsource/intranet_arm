'use client';

import { useEffect, useRef } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { usePermissions } from '@/hooks/usePermissions';
import { useReporterMode } from '@/hooks/useReporterMode';
import { statsSections } from '@/lib/statistics-navigation';

/** Secciones del módulo en el teléfono: una fila que se desliza con el dedo, igual en todas las pantallas. */
export function StatsSectionNav() {
  const pathname = usePathname() ?? '';
  const { can, isAdmin } = usePermissions();
  const strip = useRef<HTMLElement>(null);
  const { simple } = useReporterMode();
  // Quien solo reporta ya tiene sus formularios en la barra inferior.
  const sections = simple ? [] : statsSections((permission) => isAdmin || can(permission));

  // La sección abierta siempre queda a la vista, aunque esté al final de la fila.
  useEffect(() => {
    const nav = strip.current, current = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (nav && current) nav.scrollLeft = current.offsetLeft - (nav.clientWidth - current.offsetWidth) / 2;
  }, [pathname, sections.length]);

  if (sections.length < 2) return null;
  return (
    <nav ref={strip} aria-label="Secciones de Estadísticas" className="stats-sections">
      {sections.map(({ href, label }) => <Link key={href} href={href} aria-current={pathname === href ? 'page' : undefined}>{label}</Link>)}
    </nav>
  );
}
