import { CONEXION_HREF, STATS_ROOT } from './statistics-navigation';

export interface MobileTab { id: 'home' | 'report' | 'connection' | 'stats' | 'fichas' | 'events' | 'mailing' | 'volunteers'; label: string; href: string; match: string }

const MAX_TABS = 4;

/** Accesos de la barra inferior, en orden de uso. Recibe el menú ya filtrado por permisos. */
export function mobileTabs(groups: { href: string; children?: { href: string }[] }[]): MobileTab[] {
  const links = groups.flatMap((g) => g.children ? g.children.map((c) => c.href) : [g.href]);
  const has = (href: string) => links.includes(href);
  const register = `${STATS_ROOT}/registrar`;
  const stats = links.find((href) => href.startsWith(STATS_ROOT) && href !== register);
  const events = links.find((href) => href.startsWith('/dashboard/eventos'));
  const tabs: MobileTab[] = [];
  // Quien solo reporta no tiene Inicio: su primera pantalla es el formulario.
  if (has('/dashboard')) tabs.push({ id: 'home', label: 'Inicio', href: '/dashboard', match: '/dashboard' });
  if (has(register)) tabs.push({ id: 'report', label: 'Reportar', href: register, match: register });
  if (stats === CONEXION_HREF) tabs.push({ id: 'connection', label: 'Conexión', href: stats, match: stats });
  else if (stats) tabs.push({ id: 'stats', label: 'Estadísticas', href: stats, match: STATS_ROOT });
  if (has('/dashboard/fichas-tecnicas')) tabs.push({ id: 'fichas', label: 'Fichas', href: '/dashboard/fichas-tecnicas', match: '/dashboard/fichas-tecnicas' });
  if (events) tabs.push({ id: 'events', label: 'Eventos', href: events, match: '/dashboard/eventos' });
  if (has('/dashboard/mailing')) tabs.push({ id: 'mailing', label: 'Mailing', href: '/dashboard/mailing', match: '/dashboard/mailing' });
  if (has('/dashboard/voluntarios')) tabs.push({ id: 'volunteers', label: 'Voluntarios', href: '/dashboard/voluntarios', match: '/dashboard/voluntarios' });
  return tabs.slice(0, MAX_TABS);
}
