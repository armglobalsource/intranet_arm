'use client';

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import gsap from 'gsap';
import { CalendarDays } from 'lucide-react';
import { useBirthdays } from '@/hooks/useUsers';
import { useAuthStore } from '@/lib/store/auth.store';
import { localDayKey, parseBirthday, upcomingBirthdays, type UpcomingBirthday } from '@/lib/birthdays';
import { BirthdayAvatar, BirthdayStage } from './BirthdayStage';

const VISIBLE = 6;

function UpcomingList({ items, currentUserId }: { items: UpcomingBirthday[]; currentUserId?: number }) {
  const [expanded, setExpanded] = useState(false);
  const list = useRef<HTMLUListElement>(null);
  const shown = useRef(0);
  const visible = expanded ? items : items.slice(0, VISIBLE);

  // Las filas entran en cascada; al ampliar, solo se animan las nuevas.
  useLayoutEffect(() => {
    const rows = Array.from(list.current?.children ?? []).slice(shown.current);
    shown.current = visible.length;
    if (!rows.length || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const tween = gsap.fromTo(rows, { y: 16, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.45, stagger: 0.05, ease: 'power2.out', clearProps: 'all' });
    return () => { tween.progress(1).kill(); };
  }, [visible.length]);

  return <>
    <ul ref={list} className="grid gap-x-6 sm:grid-cols-2">
      {visible.map(({ person, date, daysAway, leapDayObserved }) => <li key={person.id} className="group flex min-w-0 items-center gap-3 border-b border-arm-line py-3">
        <span aria-hidden="true" className={`flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl transition-transform duration-200 group-hover:-rotate-6 group-hover:scale-105 motion-reduce:transform-none ${daysAway === 1 ? 'bg-arm-clay text-arm-cream' : 'bg-arm-sand text-arm-ink'}`}>
          <span className="font-display text-lg font-bold leading-none">{date.getDate()}</span>
          <span className="mt-0.5 text-[11px] font-medium leading-none">{date.toLocaleDateString('es', { month: 'short' }).replace('.', '')}</span>
        </span>
        <div className="min-w-0 flex-1">
          <p className="break-words text-sm font-semibold text-arm-ink">{person.firstName} {person.lastName}{String(person.id) === String(currentUserId) && <span className="ml-1 text-xs font-medium text-arm-clay">(Tú)</span>}</p>
          <p className="mt-0.5 text-xs text-arm-gray"><span className="sr-only">{date.toLocaleDateString('es', { day: 'numeric', month: 'long' })}</span> <span className={daysAway === 1 ? 'font-semibold text-arm-clay' : ''}>{daysAway === 1 ? 'Mañana' : `En ${daysAway} días`}</span></p>
          {leapDayObserved && <p className="mt-0.5 text-xs text-arm-gray">Nació el 29 de febrero; este año celebramos el 1 de marzo.</p>}
        </div>
        <BirthdayAvatar key={person.avatarUrl} person={person} className="h-10 w-10 text-xs" />
      </li>)}
    </ul>
    {items.length > VISIBLE && <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)} className="mt-3 min-h-[44px] rounded-lg px-3 text-sm font-semibold text-arm-clay hover:bg-arm-sand">
      {expanded ? 'Ver menos' : `Ver ${items.length - VISIBLE} cumpleaños más`}
    </button>}
  </>;
}

export function BirthdayPanel() {
  const { data: people = [], isLoading, isError, refetch } = useBirthdays();
  const user = useAuthStore((s) => s.user);
  const [dayKey, setDayKey] = useState<string | null>(null);
  useEffect(() => {
    const update = () => setDayKey(localDayKey());
    update();
    const timer = window.setInterval(update, 60_000);
    window.addEventListener('focus', update);
    return () => { window.clearInterval(timer); window.removeEventListener('focus', update); };
  }, []);
  const birthdays = useMemo(() => dayKey ? upcomingBirthdays(people, new Date(`${dayKey}T12:00:00`)) : [], [people, dayKey]);
  // Si hoy cumple quien mira, su saludo abre el escenario.
  const today = useMemo(() => {
    const isMe = (b: UpcomingBirthday) => String(b.person.id) === String(user?.id);
    return birthdays.filter((b) => b.daysAway === 0).sort((a, b) => Number(isMe(b)) - Number(isMe(a)));
  }, [birthdays, user?.id]);
  const upcoming = birthdays.filter((b) => b.daysAway > 0);
  // Sin cumpleaños hoy, el próximo pasa al escenario y no se repite en la lista.
  const next = today.length ? undefined : upcoming[0];
  const rest = next ? upcoming.slice(1) : upcoming;

  return <section aria-labelledby="birthday-heading" className="min-w-0 rounded-3xl border border-arm-line bg-white p-4 sm:p-6">
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
      <div>
        <h2 id="birthday-heading" className="font-display text-xl font-bold text-arm-ink">Celebramos juntos</h2>
        <p className="mt-0.5 text-sm text-arm-gray">Los cumpleaños de nuestra familia ARM.</p>
      </div>
      <Link href="/dashboard/calendario" className="-ml-3 inline-flex min-h-[44px] items-center gap-2 rounded-xl px-3 text-sm font-semibold text-arm-clay hover:bg-arm-sand sm:ml-0"><CalendarDays size={16} aria-hidden="true" /> Ver calendario</Link>
    </div>

    {isLoading || !dayKey ? <div role="status" className="mt-5">
      <span className="sr-only">Buscando las próximas celebraciones…</span>
      <div className="h-[340px] animate-pulse rounded-2xl bg-arm-sand motion-reduce:animate-none lg:w-5/12" />
    </div>
      : isError ? <div role="alert" className="mt-5 rounded-xl border border-arm-blush bg-arm-cream p-4 text-sm text-arm-clay">
        <p>No pudimos cargar los cumpleaños.</p><button onClick={() => void refetch()} className="mt-2 min-h-[44px] rounded-lg px-3 font-semibold underline">Reintentar cumpleaños</button>
      </div>
      : !birthdays.length ? <p className="mt-5 rounded-2xl bg-arm-sand px-5 py-6 text-sm text-arm-gray">No hay cumpleaños registrados para los próximos 30 días.</p>
      : <div className="mt-5 grid gap-6 lg:grid-cols-[5fr_7fr]">
        <BirthdayStage items={today} next={next} currentUserId={user?.id} greetingName={user?.preferredName || user?.firstName} dayKey={dayKey} />
        <div className="min-w-0">
          <h3 className="text-sm font-bold text-arm-ink">{next ? 'Después celebramos' : 'Próximos 30 días'}{rest.length > 0 && <span className="ml-2 font-medium text-arm-gray">{rest.length}</span>}</h3>
          {rest.length ? <UpcomingList items={rest} currentUserId={user?.id} />
            : <p className="mt-3 text-sm text-arm-gray">{next ? 'No hay más cumpleaños registrados en los próximos 30 días.' : 'No hay cumpleaños registrados para los próximos 30 días.'}</p>}
        </div>
      </div>}
    {user && !parseBirthday(user.birthDate) && <p className="mt-5 border-t border-arm-line pt-4 text-sm text-arm-gray">¡Queremos celebrar contigo! <Link href="/dashboard/perfil" className="inline-block min-h-[44px] py-3 font-semibold text-arm-clay underline underline-offset-4">Agrega tu fecha de nacimiento en tu perfil</Link>.</p>}
  </section>;
}
