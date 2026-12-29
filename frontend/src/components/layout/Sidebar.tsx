'use client';

import Link from 'next/link';
import Image from 'next/image';
import { HeartHandshake, MessageSquareText } from 'lucide-react';
import { usePathname, useRouter } from 'next/navigation';
import { useState, useRef, useEffect } from 'react';
// useEffect es usado por el menú de usuario
import { useAuthStore } from '@/lib/store/auth.store';
import { usePermissions } from '@/hooks/usePermissions';
import { useReporterMode } from '@/hooks/useReporterMode';
import { useSystemRoles } from '@/hooks/useRoles';
import { useImpersonation } from '@/hooks/useImpersonation';
import { useNotifications } from '@/hooks/useNotifications';
import { api } from '@/lib/api';
import { MobileTabBar, MobileTopbar } from './MobileNav';
import { OPEN_FEEDBACK_EVENT } from './FeedbackWidget';
import { canOpenConexion, CONEXION_HREF, STATS_ROOT, STATS_VIEWS, statsHref, statsViewPermission } from '@/lib/statistics-navigation';

// ── Tipos ─────────────────────────────────────────────────────────────────────

interface NavItem {
  href:  string;
  label: string;
  icon:  (p: { active: boolean }) => React.JSX.Element;
}

// ── Iconos ────────────────────────────────────────────────────────────────────

function HomeIcon({ active }: { active: boolean }) {
  return (
    <svg className="w-4 h-4 flex-shrink-0" viewBox="0 0 24 24" fill="none"
      stroke={active ? '#373534' : '#76706b'}
      strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 9.5L12 3l9 6.5V20a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9.5z" />
      <polyline points="9 21 9 13 15 13 15 21" />
    </svg>
  );
}

function OrgIcon({ active }: { active: boolean }) {
  return (
    <svg className="w-4 h-4 flex-shrink-0" viewBox="0 0 24 24" fill="none"
      stroke={active ? '#373534' : '#76706b'}
      strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <rect x="8" y="2" width="8" height="4" rx="1" />
      <rect x="1" y="16" width="6" height="4" rx="1" />
      <rect x="9" y="16" width="6" height="4" rx="1" />
      <rect x="17" y="16" width="6" height="4" rx="1" />
      <path d="M4 16v-4h16v4" /><path d="M12 6v6" />
    </svg>
  );
}

function ConfigIcon({ active }: { active: boolean }) {
  const c = active ? '#373534' : '#76706b';
  return (
    <svg className="w-4 h-4 flex-shrink-0" viewBox="0 0 24 24" fill="none"
      stroke={c} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </svg>
  );
}

function ProduccionIcon({ active }: { active: boolean }) {
  const c = active ? '#373534' : '#76706b';
  return (
    <svg className="w-4 h-4 flex-shrink-0" viewBox="0 0 24 24" fill="none"
      stroke={c} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <rect x="2" y="7" width="20" height="14" rx="2" />
      <path d="M16 7l-4-5-4 5" />
      <circle cx="12" cy="14" r="2" />
      <path d="M9.5 14h-3M17.5 14h-3" />
    </svg>
  );
}

function FichaIcon({ active }: { active: boolean }) {
  return (
    <svg className="w-3.5 h-3.5 flex-shrink-0" viewBox="0 0 24 24" fill="none"
      stroke={active ? '#373534' : '#76706b'}
      strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" />
      <line x1="16" y1="13" x2="8" y2="13" />
      <line x1="16" y1="17" x2="8" y2="17" />
    </svg>
  );
}

function StatsIcon({ active }: { active: boolean }) {
  const c = active ? '#373534' : '#76706b';
  return (
    <svg className="w-4 h-4 flex-shrink-0" viewBox="0 0 24 24" fill="none"
      stroke={c} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <line x1="18" y1="20" x2="18" y2="10" />
      <line x1="12" y1="20" x2="12" y2="4" />
      <line x1="6"  y1="20" x2="6"  y2="14" />
    </svg>
  );
}

function NoticiasIcon({ active }: { active: boolean }) {
  const c = active ? '#373534' : '#76706b';
  return (
    <svg className="w-4 h-4 flex-shrink-0" viewBox="0 0 24 24" fill="none"
      stroke={c} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M19 20H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h10l6 6v8a2 2 0 0 1-2 2z" />
      <polyline points="17 20 17 13 7 13 7 20" />
      <polyline points="7 4 7 8 15 8" />
    </svg>
  );
}

function SiembraIcon({ active }: { active: boolean }) {
  const c = active ? '#373534' : '#76706b';
  return (
    <svg className="w-4 h-4 flex-shrink-0" viewBox="0 0 24 24" fill="none"
      stroke={c} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="8" />
      <line x1="12" y1="8" x2="12" y2="16" />
      <line x1="9" y1="10.5" x2="15" y2="10.5" />
      <line x1="9" y1="13.5" x2="15" y2="13.5" />
    </svg>
  );
}

function MinisteriosIcon({ active }: { active: boolean }) {
  const c = active ? '#373534' : '#76706b';
  return (
    <svg className="w-4 h-4 flex-shrink-0" viewBox="0 0 24 24" fill="none"
      stroke={c} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
  );
}

// Ícono genérico para subítems de ministerios (punto + línea)
function MinisterioSubIcon({ active }: { active: boolean }) {
  return (
    <span
      className="w-1.5 h-1.5 rounded-full flex-shrink-0"
      style={{ background: active ? '#4a4745' : '#9f9a95' }}
    />
  );
}

function AdminCampusIcon({ active }: { active: boolean }) {
  const c = active ? '#373534' : '#76706b';
  return (
    <svg className="w-4 h-4 flex-shrink-0" viewBox="0 0 24 24" fill="none"
      stroke={c} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 9.5L12 3l9 6.5V20a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9.5z" />
      <polyline points="9 21 9 13 15 13 15 21" />
    </svg>
  );
}

function SoporteIcon({ active }: { active: boolean }) {
  const c = active ? '#373534' : '#76706b';
  return (
    <svg className="w-4 h-4 flex-shrink-0" viewBox="0 0 24 24" fill="none"
      stroke={c} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
      <line x1="9" y1="9" x2="15" y2="9" />
      <line x1="9" y1="13" x2="12" y2="13" />
    </svg>
  );
}

function MailingIcon({ active }: { active: boolean }) {
  const c = active ? '#373534' : '#76706b';
  return (
    <svg className="w-4 h-4 flex-shrink-0" viewBox="0 0 24 24" fill="none"
      stroke={c} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <rect x="2" y="4" width="20" height="16" rx="2" />
      <path d="M22 7l-10 7L2 7" />
    </svg>
  );
}

function TecnicosIcon({ active }: { active: boolean }) {
  const c = active ? '#373534' : '#76706b';
  return (
    <svg className="w-4 h-4 flex-shrink-0" viewBox="0 0 24 24" fill="none"
      stroke={c} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="4" width="18" height="18" rx="2" />
      <line x1="16" y1="2" x2="16" y2="6" />
      <line x1="8" y1="2" x2="8" y2="6" />
      <line x1="3" y1="10" x2="21" y2="10" />
      <path d="M9 16h2l1-3 2 6 1-3h2" />
    </svg>
  );
}

function VoluntariosIcon({ active }: { active: boolean }) {
  return <HeartHandshake size={16} strokeWidth={1.8} color={active ? '#373534' : '#76706b'} className="flex-shrink-0" aria-hidden="true" />;
}

// ── Estructura de navegación ──────────────────────────────────────────────────

interface NavGroup {
  href:        string;
  label:       string;
  /** Título de la sección del menú en que aparece el ítem. */
  section:     string;
  icon:        (p: { active: boolean }) => React.JSX.Element;
  permission?: string;
  children?: { href: string; label: string; icon: (p: { active: boolean }) => React.JSX.Element; permission?: string }[];
}

// Agrupado por secciones para que cada módulo sea fácil de encontrar.
const NAV: NavGroup[] = [
  { href: '/dashboard',                    label: 'Inicio',      section: 'General', icon: HomeIcon },
  { href: '/dashboard/produccion-general/noticias', label: 'Noticias', section: 'General', icon: NoticiasIcon, permission: 'content:view' },
  { href: '/dashboard/orgchart',           label: 'Organigrama', section: 'General', icon: OrgIcon, permission: 'orgchart:view' },
  { href: '/dashboard/correos', label: 'Correos y accesos', section: 'Servicios internos', icon: SoporteIcon },
  // Visible para todos: la pantalla muestra a cada persona lo que le corresponde.
  { href: '/dashboard/voluntarios', label: 'Voluntarios', section: 'Comunidad', icon: VoluntariosIcon },
  { href: '/dashboard/eventos', label: 'Eventos', section: 'Comunidad', icon: TecnicosIcon,
    children: [
      { href: '/dashboard/eventos', label: 'Resumen', icon: MinisterioSubIcon, permission: 'eventos:access' },
      { href: '/dashboard/eventos/gestion', label: 'Gestión de eventos', icon: MinisterioSubIcon, permission: 'eventos:access' },
      { href: '/dashboard/eventos/acceso', label: 'Control de acceso', icon: MinisterioSubIcon, permission: 'eventos:door' },
      { href: '/dashboard/eventos/configuracion', label: 'Categorías', icon: MinisterioSubIcon, permission: 'eventos:manageAll' },
      { href: '/dashboard/eventos/equipo', label: 'Equipo de eventos', icon: MinisterioSubIcon, permission: 'eventos:team' },
    ],
  },
  {
    href:    '/dashboard/produccion-general',
    label:   'Producción General',
    section: 'Producción',
    icon:    ProduccionIcon,
    children: [
      { href: '/dashboard/fichas-tecnicas',                             label: 'Fichas Técnicas', icon: FichaIcon,    permission: 'fichas:view' },
      { href: '/dashboard/produccion-general/tecnicos/disponibilidad',  label: 'Disponibilidad técnica',  icon: TecnicosIcon, permission: 'tecnicos:submit' },
    ],
  },
  { href: '/dashboard/produccion-general/finanzas', label: 'Finanzas', section: 'Producción', icon: SiembraIcon, permission: 'finanzas:view' },
  { href: STATS_ROOT, label: 'Estadísticas', section: 'Análisis y operación', icon: StatsIcon,
    children: [
      ...STATS_VIEWS.map(view => ({ href: statsHref(view.slug), label: view.label, icon: MinisterioSubIcon, permission: statsViewPermission(view.id) })),
      { href: `${STATS_ROOT}/registrar`, label: 'Registrar encuentro', icon: TecnicosIcon, permission: 'encuentros:create' },
      { href: CONEXION_HREF, label: 'Conexión', icon: MinisterioSubIcon, permission: 'conexion:access' },
      { href: `${STATS_ROOT}/revisar`, label: 'Revisar reportes', icon: FichaIcon, permission: 'encuentros:review' },
    ],
  },
  { href: '/dashboard/mailing', label: 'Mailing', section: 'Comunidad', icon: MailingIcon, permission: 'mailing:send' },
  {
    href:    '/dashboard/ministerios',
    label:   'Ministerios',
    section: 'Comunidad',
    icon:    MinisteriosIcon,
    children: [
      { href: '/dashboard/ministerios/ar-kids',    label: 'AR Kids',    icon: MinisterioSubIcon, permission: 'ministerio_ar_kids:view' },
      { href: '/dashboard/ministerios/ar-tweens',  label: 'AR Tweens',  icon: MinisterioSubIcon, permission: 'ministerio_ar_tweens:view' },
      { href: '/dashboard/ministerios/ar-teens',   label: 'AR Teens',   icon: MinisterioSubIcon, permission: 'ministerio_ar_teens:view' },
      { href: '/dashboard/ministerios/ar-jovenes', label: 'AR Jóvenes', icon: MinisterioSubIcon, permission: 'ministerio_ar_jovenes:view' },
      { href: '/dashboard/ministerios/ar-worship', label: 'AR Worship', icon: MinisterioSubIcon, permission: 'ministerio_ar_worship:view' },
      { href: '/dashboard/ministerios/ar-hombres', label: 'AR Hombres', icon: MinisterioSubIcon, permission: 'ministerio_ar_hombres:view' },
      { href: '/dashboard/ministerios/ar-mujeres', label: 'AR Mujeres', icon: MinisterioSubIcon, permission: 'ministerio_ar_mujeres:view' },
      { href: '/dashboard/ministerios/ar-gold',    label: 'AR Gold',    icon: MinisterioSubIcon, permission: 'ministerio_ar_gold:view' },
    ],
  },
];

const REPORTER_ICONS = { report: TecnicosIcon, connection: MinisteriosIcon, volunteers: VoluntariosIcon };

// ── Sidebar ───────────────────────────────────────────────────────────────────

export function Sidebar() {
  const pathname = usePathname() ?? '';
  const router   = useRouter();
  const { logout, refreshToken, user } = useAuthStore();
  const { isAdmin, can } = usePermissions();
  const { data: allRoles } = useSystemRoles();
  const reporter = useReporterMode();

  // Filtra el menú según los permisos del rol: un item sin `permission` siempre
  // se muestra; un grupo con `children` se oculta si ninguno de sus hijos quedó visible.
  // El voluntario que solo reporta ve únicamente sus formularios.
  const visibleNav: NavGroup[] = reporter.simple ? reporter.links.map(({ id, href, label }) => ({ href, label, section: 'Mis reportes', icon: REPORTER_ICONS[id] })) : NAV
    .map((item) => {
      if (item.children) {
        const visibleChildren = item.children.filter((c) => !c.permission || isAdmin || can(c.permission) || (c.permission === 'conexion:access' && canOpenConexion(can)) || (c.permission === 'eventos:access' && (can('eventos:manageAll') || can('eventos:manageCampus') || can('eventos:organize'))) || (c.permission === 'eventos:team' && (can('roles:manage') || can('eventos:manageAll') || can('eventos:manageCampus'))) || (c.permission === 'eventos:door' && (can('eventos:manageAll') || can('eventos:manageCampus') || can('eventos:organize') || can('eventos:checkin'))) || (c.href === `${STATS_ROOT}/operacion` && (can('encuentros:create') || can('encuentros:review'))));
        if (visibleChildren.length === 0) return null;
        return { ...item, children: visibleChildren };
      }
      if (item.permission && !isAdmin && !can(item.permission)) return null;
      return item;
    })
    .filter((item): item is NavGroup => item !== null);

  const canSeeConfiguracion = isAdmin
    || can('users:view') || can('roles:view') || can('cargos:view')
    || can('campus:view') || can('areas:view') || can('equipos:view');
  const impersonation = useAuthStore((s) => s.impersonation);
  const { start: startImpersonation, exit: exitImpersonation } = useImpersonation();

  const { notifications, unreadCount, markRead } = useNotifications();

  const [menuOpen,        setMenuOpen]        = useState(false);
  const [bellOpen,        setBellOpen]        = useState(false);
  const [collapsed,       setCollapsed]       = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  useEffect(() => { setMobileOpen(false); }, [pathname]);
  useEffect(() => {
    const close = (event: KeyboardEvent) => { if (event.key === 'Escape') setMobileOpen(false); };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, []);
  const [expandedGroups,  setExpandedGroups]  = useState<Set<string>>(new Set());
  const menuRef = useRef<HTMLDivElement>(null);
  const bellRef = useRef<HTMLDivElement>(null);

  // Leer preferencia guardada
  useEffect(() => {
    if (localStorage.getItem('sidebar-collapsed') === 'true') setCollapsed(true);
  }, []);

  // Auto-expandir el grupo cuyo hijo esté activo al cambiar de ruta
  useEffect(() => {
    visibleNav.forEach(({ href, children }) => {
      if (children?.some((c) => pathname.startsWith(c.href))) {
        setExpandedGroups((prev) => {
          if (prev.has(href)) return prev;
          const next = new Set(prev);
          next.add(href);
          return next;
        });
      }
    });
  }, [pathname]);

  function toggleGroup(href: string, e: React.MouseEvent) {
    // El botón solo despliega opciones; el enlace abre la página del grupo.
    e.preventDefault();
    setExpandedGroups((prev) => {
      const next = new Set(prev);
      next.has(href) ? next.delete(href) : next.add(href);
      return next;
    });
  }

  function toggleSidebar() {
    setCollapsed((prev) => {
      const next = !prev;
      localStorage.setItem('sidebar-collapsed', String(next));
      return next;
    });
  }

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
      if (bellRef.current && !bellRef.current.contains(e.target as Node)) {
        setBellOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  const initials = user
    ? ((user.firstName?.[0] ?? '') + (user.lastName?.[0] ?? '')).toUpperCase() || '??'
    : '??';
  const fullName = user ? `${user.firstName} ${user.lastName}` : '';
  const role     = user?.role?.name ?? '';

  async function handleLogout() {
    try {
      if (refreshToken) await api.post('/auth/logout', { refreshToken }).catch(() => {});
    } finally {
      logout();
      router.replace('/auth/login');
    }
  }

  return (
    <>
      <MobileTopbar />
      {mobileOpen && <button aria-label="Cerrar navegación" onClick={() => setMobileOpen(false)} className="fixed inset-x-0 bottom-[var(--mobile-nav-h)] top-12 z-30 bg-black/50 md:hidden" />}
      <MobileTabBar groups={visibleNav} open={mobileOpen} onToggle={() => setMobileOpen(!mobileOpen)} unread={unreadCount} />
      {/* Botón flotante para reabrir cuando está colapsado */}
      {collapsed && (
        <button
          onClick={toggleSidebar}
          title="Abrir menú"
          aria-label="Abrir menú de navegación"
          className="fixed left-0 top-1/2 -translate-y-1/2 z-50 hidden md:flex items-center justify-center w-11 h-12 rounded-r-md transition-all"
          style={{ background: '#fff', border: '1px solid #e3e0de', borderLeft: 'none' }}
        >
          <svg className="w-3 h-3 text-[#625c57] hover:text-[#373534]" viewBox="0 0 24 24" fill="none"
            stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="9 18 15 12 9 6" />
          </svg>
        </button>
      )}

    <aside
      id="main-navigation"
      onClickCapture={(event) => { if ((event.target as HTMLElement).closest('a')) setMobileOpen(false); }}
      style={{ background: '#fff', borderRight: '1px solid #e5e3e1' }}
      className={`app-sidebar fixed bottom-[var(--mobile-nav-h)] top-12 left-0 z-40 w-[min(320px,86vw)] flex flex-col shrink-0 print:hidden overflow-hidden transition-all duration-300 ease-in-out md:static md:translate-x-0 ${mobileOpen ? 'translate-x-0 visible' : '-translate-x-full invisible'} ${collapsed ? 'md:w-0 md:invisible' : 'md:w-56 md:visible'}`}
    >
      {/* Logo + botón colapsar */}
      <div style={{ borderBottom: '1px solid #e5e3e1' }}
        className="hidden px-4 pt-4 pb-2 md:flex items-center justify-between gap-2 min-w-[224px]">
        <div className="relative overflow-hidden group" style={{ width: 100, height: 28 }}>
          <Image src="/logo.png" alt="Logo" width={100} height={28}
            className="object-contain brightness-0" priority />
          <div
            className="absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-700 ease-in-out pointer-events-none"
            style={{ background: 'linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.25) 50%, transparent 100%)' }}
          />
        </div>
        <button
          onClick={toggleSidebar}
          title="Ocultar menú"
          className="hidden md:flex items-center justify-center w-8 h-8 rounded-md transition-all hover:bg-[#f7f0ea] flex-shrink-0"
        >
          <svg className="w-3.5 h-3.5 text-[#625c57] hover:text-[#373534]" viewBox="0 0 24 24" fill="none"
            stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="15 18 9 12 15 6" />
          </svg>
        </button>
      </div>

      {/* Nav */}
      <nav aria-label="Navegación principal" className="app-sidebar-scroll min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-3 pb-3 pt-1 min-w-[224px]">
        {visibleNav.map(({ href, label, section, icon: Icon, children }, index) => {
          const childActive  = children?.some((c) => pathname.startsWith(c.href)) ?? false;
          const isExpanded   = expandedGroups.has(href);
          const newSection   = index === 0 || visibleNav[index - 1].section !== section;

          const active =
            href === '/dashboard'
              ? pathname === '/dashboard'
              : href === '/dashboard/produccion-general'
                ? pathname === '/dashboard/produccion-general'
                  || pathname.startsWith('/dashboard/fichas-tecnicas')
                  || childActive
                // Si otro ítem calza más exacto (ej. Registrar encuentro dentro de Estadísticas), ese es el activo.
                : pathname.startsWith(href) && !visibleNav.some((o) => o.href.length > href.length && o.href.startsWith(href) && pathname.startsWith(o.href));

          return (
            <div key={href} className="space-y-0.5">
              {newSection && <p className="nav-section-label">{section}</p>}
              {/* Ítem principal */}
              <div className="relative">
                <Link
                  href={href === STATS_ROOT ? children?.[0]?.href ?? href : href}
                  aria-current={active && !children ? 'page' : undefined}
                  data-active={active}
                  className={`nav-item ${children ? 'pr-10' : ''}`}
                >
                  <span className="nav-icon"><Icon active={active} /></span>
                  <span className="flex-1">{label}</span>
                </Link>
                {/* Expandir no cambia de página */}
                {children && (
                  <button onClick={(e) => toggleGroup(href, e)} aria-expanded={isExpanded} aria-label={`${isExpanded ? 'Contraer' : 'Expandir'} ${label}`} className="absolute right-0 top-1/2 flex h-11 w-11 -translate-y-1/2 md:right-1 md:h-8 md:w-8 items-center justify-center rounded-md text-[#84807c] transition-colors hover:bg-[#f7f0ea] hover:text-[#373534]">
                    <svg
                      className={`w-3 h-3 flex-shrink-0 transition-transform duration-200 ${isExpanded ? 'rotate-180' : ''}`}
                      viewBox="0 0 24 24" fill="none" stroke="currentColor"
                      strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"
                    >
                      <polyline points="6 9 12 15 18 9" />
                    </svg>
                  </button>
                )}
              </div>

              {/* Sub-ítems colapsables */}
              {children && isExpanded && (
                <div className="nav-submenu space-y-0.5">
                  {children.map(({ href: chref, label: clabel, icon: CIcon }) => {
                    const cActive = pathname.startsWith(chref) && !children.some(other => other.href.length > chref.length && pathname.startsWith(other.href));
                    return (
                      <Link
                        key={chref}
                        href={chref}
                        aria-current={cActive ? 'page' : undefined}
                        data-active={cActive}
                        className="nav-subitem"
                      >
                        <span className="nav-icon"><CIcon active={cActive} /></span>
                        {clabel}
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}

        {/* Administración: campus, configuración y soporte */}
        {(isAdmin || can('campus:edit') || canSeeConfiguracion) && (
          <div className="space-y-0.5">
            <p className="nav-section-label">Administración</p>
            {[
              { href: '/dashboard/administracion-campus', label: 'Administración de campus', icon: AdminCampusIcon, show: isAdmin || can('campus:edit') },
              { href: '/dashboard/directorio',            label: 'Configuración',            icon: ConfigIcon,      show: canSeeConfiguracion },
              { href: '/dashboard/soporte',               label: 'Soporte',                  icon: SoporteIcon,     show: isAdmin },
            ].filter((item) => item.show).map(({ href, label, icon: Icon }) => {
              const active = pathname.startsWith(href);
              return (
                <Link key={href} href={href} aria-current={active ? 'page' : undefined} data-active={active} className="nav-item">
                  <span className="nav-icon"><Icon active={active} /></span>
                  {label}
                </Link>
              );
            })}
          </div>
        )}
        {/* En el teléfono reemplaza al botón flotante, que tapaba el contenido. */}
        <button type="button" onClick={() => { setMobileOpen(false); window.dispatchEvent(new Event(OPEN_FEEDBACK_EVENT)); }} className="nav-item w-full md:hidden">
          <span className="nav-icon"><MessageSquareText size={16} color="#76706b" aria-hidden="true" /></span>
          Reportar un problema
        </button>
      </nav>

      {/* Notificaciones */}
      <div ref={bellRef} style={{ borderTop: '1px solid #e5e3e1' }}
        className="relative px-3 py-2 min-w-[224px]">
        {bellOpen && (
          <div
            className="absolute bottom-full left-3 right-3 mb-1 rounded-lg overflow-hidden shadow-lg"
            style={{ background: '#fff', border: '1px solid #e3e0de', maxHeight: 320 }}
          >
            <p className="px-3 pt-2.5 pb-1 text-[10px] font-semibold uppercase tracking-widest"
              style={{ color: '#827d78' }}>
              Notificaciones
            </p>
            {notifications.length === 0 ? (
              <p className="px-3 py-3 text-[12px] text-[#6c6864]">Sin notificaciones</p>
            ) : (
              <div className="overflow-y-auto" style={{ maxHeight: 260 }}>
                {notifications.slice(0, 10).map((n) => (
                  <button
                    key={n.id}
                    onClick={() => {
                      if (!n.read) markRead(n.id);
                      setBellOpen(false);
                      if (n.link) router.push(n.link);
                    }}
                    className="w-full text-left px-3 py-2.5 flex gap-2.5 items-start transition-all hover:bg-[#f8f2ed]"
                    style={{ borderTop: '1px solid #f4efea' }}
                  >
                    <span
                      className="mt-1 flex-shrink-0 w-1.5 h-1.5 rounded-full"
                      style={{ background: n.read ? 'transparent' : '#3b82f6' }}
                    />
                    <div className="flex-1 min-w-0">
                      <p className={`text-[12px] leading-snug ${n.read ? 'text-[#6c6864]' : 'text-[#32302f] font-medium'}`}>
                        {n.title}
                      </p>
                      {n.body && (
                        <p className="text-[11px] text-[#84807c] mt-0.5 truncate">{n.body}</p>
                      )}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        <button
          onClick={() => { setBellOpen((o) => !o); setMenuOpen(false); }}
          className="flex min-h-[44px] items-center gap-2.5 w-full rounded-lg px-2 py-1.5 hover:bg-[#f8f2ed] md:min-h-0 transition-all text-left"
        >
          <div className="relative flex-shrink-0">
            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none"
              stroke="#76706b" strokeWidth="1.8"
              strokeLinecap="round" strokeLinejoin="round">
              <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
              <path d="M13.73 21a2 2 0 0 1-3.46 0" />
            </svg>
            {unreadCount > 0 && (
              <span
                className="absolute -top-1 -right-1 flex items-center justify-center rounded-full text-white font-bold leading-none"
                style={{ background: '#ef4444', fontSize: 8, minWidth: 13, height: 13, padding: '0 2px' }}
              >
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </div>
          <span className="text-[12px] text-[#6c6864]">
            {unreadCount > 0 ? `${unreadCount} nueva${unreadCount > 1 ? 's' : ''}` : 'Notificaciones'}
          </span>
        </button>
      </div>

      {/* Usuario con menú */}
      <div ref={menuRef} style={{ borderTop: '1px solid #e5e3e1' }}
        className="relative px-3 py-3 min-w-[224px]">
        {menuOpen && (
          <div
            className="absolute bottom-full left-3 right-3 mb-1 rounded-lg overflow-hidden shadow-lg"
            style={{ background: '#fff', border: '1px solid #e3e0de' }}
          >
            <Link
              href="/dashboard/perfil"
              onClick={() => setMenuOpen(false)}
              className="flex items-center gap-2.5 px-3 py-2.5 text-[12px] text-[#625c57] hover:text-[#373534] hover:bg-[#f8f2ed] transition-all"
            >
              <svg className="w-3.5 h-3.5 flex-shrink-0" viewBox="0 0 24 24" fill="none"
                stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                <circle cx="12" cy="7" r="4" />
              </svg>
              Mi perfil
            </Link>
            {/* Simular rol (admin-only, o salir si ya está simulando) */}
            {(isAdmin || impersonation) && (
              <div style={{ borderTop: '1px solid #e3e0de' }}>
                {impersonation ? (
                  <button
                    onClick={() => { setMenuOpen(false); exitImpersonation(); }}
                    className="flex items-center gap-2.5 w-full px-3 py-2.5 text-[12px] transition-all"
                    style={{ color: '#f59e0b' }}
                    onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.background = 'rgba(245,158,11,0.1)'; }}
                    onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.background = ''; }}
                  >
                    <svg className="w-3.5 h-3.5 flex-shrink-0" viewBox="0 0 24 24" fill="none"
                      stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                      <polyline points="16 17 21 12 16 7" />
                      <line x1="21" y1="12" x2="9" y2="12" />
                    </svg>
                    Salir de simulación
                  </button>
                ) : (
                  <>
                    <p className="px-3 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-widest"
                      style={{ color: '#827d78' }}>
                      Simular rol
                    </p>
                    {(allRoles ?? [])
                      .filter((r: any) => r.name !== 'admin' && r.isActive)
                      .map((role: any) => (
                        <button
                          key={role.id}
                          onClick={() => { setMenuOpen(false); startImpersonation(role.id); }}
                          className="flex items-center gap-2.5 w-full px-3 py-2 text-[12px] text-[#625c57] hover:text-[#373534] hover:bg-[#f8f2ed] transition-all"
                        >
                          <svg className="w-3 h-3 flex-shrink-0" viewBox="0 0 24 24" fill="none"
                            stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                            <circle cx="12" cy="7" r="4" />
                          </svg>
                          {role.name}
                        </button>
                      ))}
                  </>
                )}
              </div>
            )}

            <button
              onClick={handleLogout}
              className="flex items-center gap-2.5 w-full px-3 py-2.5 text-[12px] text-[#6c6864] hover:text-[#373534] hover:bg-[#f8f2ed] transition-all"
              style={{ borderTop: '1px solid #e3e0de' }}
            >
              <svg className="w-3.5 h-3.5 flex-shrink-0" viewBox="0 0 24 24" fill="none"
                stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                <polyline points="16 17 21 12 16 7" />
                <line x1="21" y1="12" x2="9" y2="12" />
              </svg>
              Cerrar sesión
            </button>
          </div>
        )}

        <button
          onClick={() => setMenuOpen((o) => !o)}
          className="flex min-h-[44px] items-center gap-2.5 w-full rounded-lg px-1 py-1 hover:bg-[#f8f2ed] md:min-h-0 transition-all text-left"
        >
          {user?.avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={user.avatarUrl} alt={fullName}
              className="w-7 h-7 rounded-full object-cover flex-shrink-0" />
          ) : (
            <div
              className="w-7 h-7 rounded-full flex-shrink-0 flex items-center justify-center text-[10px] font-semibold"
              style={{ background: '#f2e9e1', color: '#4a4745' }}
            >
              {initials}
            </div>
          )}
          <div className="flex-1 min-w-0">
            <p className="text-[#32302f] text-[12px] font-medium truncate leading-none">{fullName}</p>
            {impersonation ? (
              <p className="text-[10px] mt-0.5 truncate font-semibold" style={{ color: '#f59e0b' }}>
                ⟳ {impersonation.roleName}
              </p>
            ) : (
              role && <p className="text-[#6c6864] text-[10px] mt-0.5 truncate">{role}</p>
            )}
          </div>
          <svg
            className={`w-3 h-3 flex-shrink-0 text-[#84807c] transition-transform ${menuOpen ? 'rotate-180' : ''}`}
            viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
            strokeLinecap="round" strokeLinejoin="round"
          >
            <polyline points="18 15 12 9 6 15" />
          </svg>
        </button>
      </div>
    </aside>
    </>
  );
}
