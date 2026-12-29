import { CONEXION_HREF, STATS_ROOT } from './statistics-navigation';

export const REGISTER_HREF = `${STATS_ROOT}/registrar`;
/** Lo que trae toda cuenta de voluntario y no obliga a mostrarle el menú completo. */
const BASE = ['content:view', 'orgchart:view', 'directory:view', 'encuentros:view'];
const REPORT = ['encuentros:create', 'conexion:report'];

/**
 * Voluntario que entra solo a reportar: registra encuentros o ingresa Conexión, y nada más.
 * Con cualquier otro permiso (aprobar, ver cifras, fichas, eventos…) conserva el menú completo.
 */
export function onlyReports(permissions: string[]) {
  return permissions.some((p) => REPORT.includes(p)) && permissions.every((p) => REPORT.includes(p) || BASE.includes(p));
}

export interface ReporterLink { id: 'report' | 'connection' | 'volunteers'; href: string; label: string }

/** El menú del voluntario que reporta. «Mi servicio» aparece solo si está en un equipo, para responder sus convocatorias. */
export function reporterLinks(permissions: string[], sirve = false): ReporterLink[] {
  return [
    ...(permissions.includes('encuentros:create') ? [{ id: 'report' as const, href: REGISTER_HREF, label: 'Registrar encuentro' }] : []),
    ...(permissions.includes('conexion:report') ? [{ id: 'connection' as const, href: CONEXION_HREF, label: 'Conexión' }] : []),
    ...(sirve ? [{ id: 'volunteers' as const, href: '/dashboard/voluntarios', label: 'Mi servicio' }] : []),
  ];
}
