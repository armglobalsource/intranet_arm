'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { BarChart3, CalendarCheck, FileText, HeartHandshake, Home, Mail, Menu, PenSquare, UserPlus, X, type LucideIcon } from 'lucide-react';
import { useAuthStore } from '@/lib/store/auth.store';
import { mobileTabs, type MobileTab } from '@/lib/mobile-tabs';

const ICONS: Record<MobileTab['id'], LucideIcon> = {
  home: Home, report: PenSquare, connection: UserPlus, stats: BarChart3, fichas: FileText, events: CalendarCheck, mailing: Mail, volunteers: HeartHandshake,
};

/** Cabecera del teléfono: dónde estoy y mi perfil. El menú vive abajo, al alcance del pulgar. */
export function MobileTopbar() {
  const user = useAuthStore((s) => s.user);
  const initials = ((user?.firstName?.[0] ?? '') + (user?.lastName?.[0] ?? '')).toUpperCase() || '?';
  return (
    <div className="fixed inset-x-0 top-0 z-50 flex h-12 items-center gap-3 border-b border-[#e5e3e1] bg-white pl-4 pr-1 md:hidden print:hidden">
      <Link href="/dashboard" aria-label="ARM Global, ir al inicio" className="flex min-h-[44px] items-center">
        <Image src="/logo.png" alt="" width={92} height={26} className="h-auto w-[88px] object-contain brightness-0" priority />
      </Link>
      <span className="ml-auto truncate text-[13px] font-medium text-[#625c57]">{user?.campus?.name ?? 'Mi espacio'}</span>
      <Link href="/dashboard/perfil" aria-label="Mi perfil" className="flex h-11 w-11 shrink-0 items-center justify-center">
        {user?.avatarUrl
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={user.avatarUrl} alt="" className="h-8 w-8 rounded-full object-cover" />
          : <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#f2e9e1] text-[11px] font-bold text-[#4a4745]">{initials}</span>}
      </Link>
    </div>
  );
}

/** Barra inferior del teléfono: hasta cuatro accesos según permisos y el menú completo. */
export function MobileTabBar({ groups, open, onToggle, unread }: {
  groups: { href: string; children?: { href: string }[] }[]; open: boolean; onToggle: () => void; unread: number;
}) {
  const pathname = usePathname() ?? '';
  const tabs = mobileTabs(groups);
  // Gana la ruta más específica: «Reportar» vive dentro de Estadísticas.
  const active = [...tabs].sort((a, b) => b.match.length - a.match.length)
    .find((t) => t.match === '/dashboard' ? pathname === t.match : pathname.startsWith(t.match))?.id;
  const cell = 'relative flex min-w-[56px] flex-auto flex-col items-center justify-center gap-1 text-[11px] font-semibold leading-none focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#4a4745]';
  return (
    <nav aria-label="Accesos rápidos" className="mobile-tabbar fixed inset-x-0 bottom-0 z-50 flex h-[var(--mobile-nav-h)] border-t border-[#e5e3e1] bg-white pb-[env(safe-area-inset-bottom,0px)] md:hidden print:hidden">
      {tabs.map((tab) => {
        const Icon = ICONS[tab.id], on = !open && active === tab.id;
        return (
          <Link key={tab.id} href={tab.href} aria-current={on ? 'page' : undefined} className={`${cell} ${on ? 'text-[#1d1d1b]' : 'text-[#716b66]'}`}>
            <span className={`flex h-7 w-12 items-center justify-center rounded-full ${on ? 'bg-[#f1e6dc]' : ''}`}><Icon size={20} strokeWidth={on ? 2.3 : 1.9} aria-hidden="true" /></span>
            <span className="max-w-full truncate px-0.5">{tab.label}</span>
          </Link>
        );
      })}
      <button type="button" onClick={onToggle} aria-expanded={open} aria-controls="main-navigation" aria-label={open ? 'Cerrar menú' : 'Abrir menú'} className={`${cell} ${open ? 'text-[#1d1d1b]' : 'text-[#716b66]'}`}>
        <span className={`relative flex h-7 w-12 items-center justify-center rounded-full ${open ? 'bg-[#f1e6dc]' : ''}`}>
          {open ? <X size={20} aria-hidden="true" /> : <Menu size={20} aria-hidden="true" />}
          {!open && unread > 0 && <span className="absolute right-1.5 top-0 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#c2410c] px-1 text-[10px] font-bold text-white">{unread > 9 ? '9+' : unread}</span>}
        </span>
        <span>Menú</span>
      </button>
    </nav>
  );
}
