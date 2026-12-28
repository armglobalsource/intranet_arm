export const STATS_ROOT = '/dashboard/produccion-general/estadisticas';
export const STATS_VIEWS = [
  { id: 'summary', slug: '', label: 'Resumen', description: 'Indicadores principales y comparación del período.' },
  { id: 'operations', slug: 'operacion', label: 'Control de reportes', description: 'Faltantes, revisión y aprobación por semana y campus.' },
  { id: 'weekly', slug: 'reporte-semanal', label: 'Reporte semanal', description: 'Informe semanal de todos los campus para descargar o enviar por correo.' },
  { id: 'campuses', slug: 'campus', label: 'Campus', description: 'Resultados por país y campus, con su contexto de registro.' },
  { id: 'trends', slug: 'evolucion', label: 'Evolución', description: 'Tendencias de asistencia y distribución de las participaciones.' },
  { id: 'projections', slug: 'proyecciones', label: 'Proyecciones', description: 'Escenarios de asistencia para las próximas cuatro semanas.' },
  { id: 'quality', slug: 'calidad', label: 'Calidad de datos', description: 'Cobertura del período y datos que necesitan revisión.' },
  { id: 'records', slug: 'registros', label: 'Registros', description: 'Consulta el detalle que respalda los indicadores.' },
  { id: 'team', slug: 'equipo', label: 'Equipo', description: 'Quiénes administran Estadísticas: dales o quítales acceso.' },
  { id: 'manual', slug: 'manual', label: 'Manual', description: 'Cómo registrar, revisar, corregir y analizar los reportes.' },
] as const;
export type StatsView = typeof STATS_VIEWS[number]['id'];
/** Permiso que muestra cada vista en el menú. */
export function statsViewPermission(id: StatsView) {
  return id === 'weekly' ? 'estadisticas:viewAll' : id === 'team' ? 'estadisticas:manage' : 'estadisticas:view';
}
/** Reporte de Conexión: lo ingresa su equipo, lo revisa el administrador y lo consulta quien ve Estadísticas. */
export const CONEXION_HREF = `${STATS_ROOT}/conexion`;
export const canOpenConexion = (allowed: (permission: string) => boolean) => ['conexion:report', 'conexion:review', 'encuentros:review', 'estadisticas:view', 'estadisticas:viewAll'].some(allowed);
export function statsHref(slug: string) { return slug ? `${STATS_ROOT}/${slug}` : STATS_ROOT; }
/** Secciones del módulo en el teléfono, en orden de uso diario y según permisos. */
export function statsSections(allowed: (permission: string) => boolean) {
  const reports = allowed('encuentros:create') || allowed('encuentros:review');
  const view = (id: StatsView) => {
    const item = STATS_VIEWS.find(v => v.id === id)!;
    return { href: statsHref(item.slug), label: item.label, show: allowed(statsViewPermission(id)) || (id === 'operations' && reports) };
  };
  return [
    view('summary'),
    { href: `${STATS_ROOT}/registrar`, label: 'Registrar', show: allowed('encuentros:create') },
    { href: CONEXION_HREF, label: 'Conexión', show: canOpenConexion(allowed) },
    view('operations'),
    { href: `${STATS_ROOT}/revisar`, label: 'Revisar', show: allowed('encuentros:review') },
    ...(['weekly', 'campuses', 'trends', 'records', 'projections', 'quality', 'team', 'manual'] as const).map(view),
  ].filter(section => section.show).map(({ href, label }) => ({ href, label }));
}
export function statsView(pathname: string) {
  return STATS_VIEWS.find(view => statsHref(view.slug) === pathname) ?? STATS_VIEWS[0];
}
