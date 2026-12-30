'use client';

// Escenario de cumpleaños: globos que suben y se mecen (GSAP), la persona que celebramos y confeti.
// Hoy hay cumpleaños → fondo arcilla y, si son varios, van pasando uno a uno.
// Hoy no hay → fondo arena con la cuenta regresiva al próximo.

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { PartyPopper } from 'lucide-react';
import { throwConfetti } from '@/lib/confetti';
import type { UpcomingBirthday } from '@/lib/birthdays';

const ROTATE_MS = 7000;
const CONFETTI_KEY = 'arm-birthday-confetti';

const BALLOONS = {
  party: [
    { right: '36%', top: 34, width: 44, color: '#e17b5f' },
    { right: '21%', top: 72, width: 54, color: '#fff9f4' },
    { right: '5%', top: 22, width: 66, color: '#ebb6a7' },
  ],
  quiet: [
    { right: '21%', top: 58, width: 44, color: '#ebb6a7' },
    { right: '6%', top: 24, width: 58, color: '#e17b5f' },
  ],
};

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function BirthdayAvatar({ person, className }: { person: UpcomingBirthday['person']; className: string }) {
  const [failed, setFailed] = useState(false);
  return person.avatarUrl && !failed ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={person.avatarUrl} alt="" loading="lazy" onError={() => setFailed(true)} className={`shrink-0 rounded-full object-cover ${className}`} />
  ) : <span className={`flex shrink-0 items-center justify-center rounded-full bg-[#f8e3db] font-display font-bold text-arm-clay ${className}`} aria-hidden="true">
    {((person.firstName?.[0] ?? '') + (person.lastName?.[0] ?? '')).toUpperCase() || '?'}
  </span>;
}

/** Decorativo: al tocar un globo revienta con un poco de confeti y vuelve a subir. */
function Balloons({ party }: { party: boolean }) {
  const root = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (reducedMotion()) return;
    const ctx = gsap.context(() => {
      gsap.utils.toArray<HTMLElement>('[data-balloon]').forEach((balloon, i) => {
        gsap.from(balloon, { y: 380, duration: 1.6 + i * 0.25, delay: i * 0.15, ease: 'power3.out' });
        // El vaivén va en la capa interior para no pelear con la entrada.
        gsap.to(balloon.firstElementChild, { y: -10, rotation: i % 2 ? 4 : -4, transformOrigin: '50% 100%', duration: 2.4 + i * 0.4, repeat: -1, yoyo: true, ease: 'sine.inOut' });
      });
    }, root);
    return () => ctx.revert();
  }, [party]);

  function pop(balloon: HTMLElement) {
    if (reducedMotion() || gsap.isTweening(balloon)) return;
    void throwConfetti(balloon.querySelector('ellipse')!, 'pop');
    gsap.timeline()
      .to(balloon, { scale: 1.25, autoAlpha: 0, duration: 0.12, ease: 'power2.out' })
      .set(balloon, { scale: 1, y: 380 }, '+=0.9')
      .to(balloon, { autoAlpha: 1, y: 0, duration: 1.7, ease: 'power3.out' });
  }

  return <div ref={root} className="pointer-events-none absolute inset-0" aria-hidden="true">
    {BALLOONS[party ? 'party' : 'quiet'].map((b) => (
      <div key={b.right} data-balloon style={{ right: b.right, top: b.top, width: b.width }} className="absolute">
        <svg viewBox="0 0 60 190" className="block w-full overflow-visible">
          <path d="M30 76 C 22 108, 40 134, 29 190" fill="none" stroke={party ? '#fff9f4' : '#96523f'} strokeOpacity="0.45" strokeWidth="1.4" />
          <path d="M30 70 l-5 8 h10 z" fill={b.color} />
          <ellipse cx="30" cy="36" rx="28" ry="35" fill={b.color} className="pointer-events-auto cursor-pointer" onClick={(e) => pop(e.currentTarget.closest<HTMLElement>('[data-balloon]')!)} />
          <ellipse cx="20" cy="22" rx="5" ry="9" fill="#ffffff" fillOpacity="0.4" transform="rotate(24 20 22)" />
        </svg>
      </div>
    ))}
  </div>;
}

export function BirthdayStage({ items, next, currentUserId, greetingName, dayKey }: {
  /** Quienes cumplen hoy. */
  items: UpcomingBirthday[];
  /** El próximo cumpleaños, cuando hoy no hay ninguno. */
  next?: UpcomingBirthday;
  currentUserId?: number;
  greetingName?: string;
  dayKey: string;
}) {
  const stage = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [chosen, setChosen] = useState(false);

  const party = items.length > 0;
  const current = items[index % Math.max(items.length, 1)] ?? next;
  const mine = party && String(current?.person.id) === String(currentUserId);

  // Con varios cumpleaños, el escenario avanza solo hasta que alguien elige una persona.
  useEffect(() => {
    if (items.length < 2 || paused || chosen || reducedMotion()) return;
    const timer = window.setInterval(() => setIndex((i) => (i + 1) % items.length), ROTATE_MS);
    return () => window.clearInterval(timer);
  }, [items.length, paused, chosen]);

  // Cada persona entra con un pequeño rebote.
  useLayoutEffect(() => {
    if (!card.current || reducedMotion()) return;
    const ctx = gsap.context(() => {
      gsap.from('[data-avatar]', { scale: 0.5, rotation: -10, autoAlpha: 0, duration: 0.7, ease: 'back.out(2)' });
      gsap.from('[data-line]', { y: 18, autoAlpha: 0, duration: 0.5, stagger: 0.08, delay: 0.1, ease: 'power2.out' });
    }, card);
    return () => ctx.revert();
  }, [current?.person.id]);

  // Confeti de bienvenida: una vez al día, cuando el escenario entra en pantalla.
  useEffect(() => {
    const el = stage.current;
    if (!party || !el) return;
    try { if (localStorage.getItem(CONFETTI_KEY) === dayKey) return; } catch { return; }
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      try { localStorage.setItem(CONFETTI_KEY, dayKey); } catch { /* sin almacenamiento: solo se repetirá */ }
      void throwConfetti(el);
    }, { threshold: 0.6 });
    observer.observe(el);
    return () => observer.disconnect();
  }, [party, dayKey]);

  if (!current) return null;
  const { person, date, daysAway, leapDayObserved } = current;

  return <div ref={stage}
    onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}
    onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}
    className={`relative flex min-h-[340px] flex-col justify-end overflow-hidden rounded-2xl p-5 sm:p-6 ${party ? 'bg-arm-clay text-arm-cream' : 'bg-arm-sand text-arm-ink'}`}>
    <Balloons party={party} />

    <div ref={card} key={person.id} className="pointer-events-none relative">
      <div data-avatar className="w-fit">
        <BirthdayAvatar person={person} className={`h-24 w-24 text-3xl ring-4 ${party ? 'ring-arm-cream' : 'ring-white'}`} />
      </div>
      <p data-line className={`mt-5 text-sm font-semibold ${party ? 'text-arm-blush' : 'text-arm-clay'}`}>
        {party ? 'Hoy celebramos' : 'El próximo cumpleaños'}
      </p>
      <p data-line className="mt-1 text-balance break-words font-display text-[28px] font-bold leading-[1.1] sm:text-[32px]">
        {mine ? `¡Feliz cumpleaños, ${greetingName || person.firstName}!` : `${person.firstName} ${person.lastName}`}
      </p>
      <p data-line className={`mt-2 max-w-[42ch] text-sm leading-relaxed ${party ? 'text-arm-cream' : 'text-arm-gray'}`}>
        {mine ? 'Damos gracias a Dios por tu vida. ¡Qué alegría compartir este nuevo año contigo!'
          : party ? 'Damos gracias a Dios por su vida. Hoy es un buen día para enviarle un saludo.'
            : <><strong className="font-semibold text-arm-ink">{daysAway === 1 ? 'Es mañana' : `Faltan ${daysAway} días`}</strong>, el {date.toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', '')}.</>}
      </p>
      {leapDayObserved && <p className="mt-1 text-xs">Nació el 29 de febrero; este año celebramos el 1 de marzo.</p>}
    </div>

    {party && <div className="relative mt-5 flex flex-wrap items-center gap-3">
      <button type="button" onClick={(e) => void throwConfetti(e.currentTarget)}
        className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-arm-cream px-5 text-sm font-semibold text-arm-ink transition-transform hover:-translate-y-0.5 active:scale-95 motion-reduce:hidden">
        <PartyPopper size={17} aria-hidden="true" /> Lanzar confeti
      </button>
      {items.length > 1 && <ul className="flex flex-wrap gap-1" aria-label="Cumpleaños de hoy">
        {items.map((b, i) => {
          const active = b === current;
          return <li key={b.person.id}>
            <button type="button" aria-pressed={active} aria-label={`${b.person.firstName} ${b.person.lastName}`} title={`${b.person.firstName} ${b.person.lastName}`}
              onClick={() => { setIndex(i); setChosen(true); }}
              className="flex h-11 w-11 items-center justify-center rounded-full">
              <BirthdayAvatar person={b.person} className={`h-9 w-9 text-xs transition ${active ? 'ring-2 ring-arm-cream' : 'opacity-60 hover:opacity-100'}`} />
            </button>
          </li>;
        })}
      </ul>}
    </div>}
  </div>;
}
