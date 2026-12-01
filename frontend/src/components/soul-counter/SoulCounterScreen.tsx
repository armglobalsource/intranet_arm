'use client';

// Pantalla para las TV de los campus: total de personas que han recibido a Jesús desde 2020.
// Consulta cada 20 segundos; cuando un campus sube reportes aprobados y el total crece,
// aparece Jesús de luz con los brazos abiertos, se anuncia cuánto subió y el número cuenta hacia arriba.
// ?campus=santiago muestra además el aporte de ese campus · ?prueba=1 reproduce la celebración al abrir.

import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { celebrationText, findCampus, formatCount, increments, type SoulCount } from '@/lib/soul-counter';
import s from './soul-counter.module.css';

const POLL_MS = 20_000;
/** La celebración dura 6,6 s; el número empieza a contar cuando se va. */
const PARTY_MS = 6_600, COUNT_AT_MS = 5_400, COUNT_MS = 3_200;
const ENDPOINT = '/api/v1/public/contador-almas';

/** Silueta de luz, sin rostro, que abre los brazos. */
function JesusLight() {
  return (
    <svg className={s.jesus} viewBox="0 0 400 520" role="img" aria-label="Jesús con los brazos abiertos">
      <defs>
        <radialGradient id="soul-robe" cx="50%" cy="28%" r="80%">
          <stop offset="0%" stopColor="#fffdf3" />
          <stop offset="55%" stopColor="#fde68a" />
          <stop offset="100%" stopColor="#f59e0b" stopOpacity=".85" />
        </radialGradient>
        <radialGradient id="soul-halo" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#fffbe6" stopOpacity=".95" />
          <stop offset="60%" stopColor="#fde68a" stopOpacity=".45" />
          <stop offset="100%" stopColor="#fde68a" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="200" cy="90" r="62" fill="url(#soul-halo)" />
      {/* Mangas acampanadas: la tela cae desde la muñeca hasta la axila. */}
      <g className={s.armL}>
        <path d="M180 148 C140 146 100 128 62 106 L57 127 C84 150 102 178 110 216 C134 208 158 198 182 192 Z" fill="url(#soul-robe)" />
        <circle cx="53" cy="113" r="10" fill="#fffbe6" />
      </g>
      <g className={s.armR}>
        <path d="M220 148 C260 146 300 128 338 106 L343 127 C316 150 298 178 290 216 C266 208 242 198 218 192 Z" fill="url(#soul-robe)" />
        <circle cx="347" cy="113" r="10" fill="#fffbe6" />
      </g>
      {/* Túnica con vuelo hacia el borde. */}
      <path d="M200 122 C182 122 170 132 164 150 C150 260 132 380 110 478 Q200 508 290 478 C268 380 250 260 236 150 C230 132 218 122 200 122 Z" fill="url(#soul-robe)" />
      <path d="M200 150 C198 260 196 380 200 486" fill="none" stroke="#fffbe6" strokeOpacity=".45" strokeWidth="3" />
      <circle cx="200" cy="92" r="26" fill="#fffbe6" />
    </svg>
  );
}

const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);

export function SoulCounterScreen() {
  const params = useSearchParams();
  const campusParam = params?.get('campus');
  const test = params?.get('prueba') === '1';
  const [data, setData] = useState<SoulCount | null>(null);
  const [shown, setShown] = useState<{ total: number; campus: number }>({ total: 0, campus: 0 });
  const [counting, setCounting] = useState(false);
  const [party, setParty] = useState<{ key: number; delta: number; campus: string[] } | null>(null);
  const [failures, setFailures] = useState(0);
  const [idle, setIdle] = useState(false);
  const last = useRef<SoulCount | null>(null);
  const frame = useRef(0);
  const visible = useRef({ total: 0, campus: 0 });
  const timers = useRef<number[]>([]);
  const reduced = useRef(false);

  const campusTotal = useCallback((c: SoulCount | null) => (c ? findCampus(c.campus, campusParam)?.total ?? 0 : 0), [campusParam]);

  /** Cuenta desde la cifra visible hasta la nueva. */
  const show = useCallback((v: { total: number; campus: number }) => { visible.current = v; setShown(v); }, []);
  const countTo = useCallback((to: { total: number; campus: number }, ms: number) => {
    cancelAnimationFrame(frame.current);
    if (reduced.current || ms <= 0) { show(to); setCounting(false); return; }
    setCounting(true);
    const from = visible.current, start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / ms), k = easeOut(t);
      show({ total: from.total + (to.total - from.total) * k, campus: from.campus + (to.campus - from.campus) * k });
      if (t < 1) frame.current = requestAnimationFrame(step); else setCounting(false);
    };
    frame.current = requestAnimationFrame(step);
  }, [show]);

  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)); };

  const celebrate = useCallback((prev: SoulCount, next: SoulCount) => {
    const inc = increments(prev, next);
    setParty({ key: Date.now(), delta: inc.delta, campus: inc.campus.map((c) => c.nombre) });
    later(() => countTo({ total: next.total, campus: campusTotal(next) }, COUNT_MS), reduced.current ? 0 : COUNT_AT_MS);
    later(() => setParty(null), reduced.current ? 4000 : PARTY_MS);
  }, [countTo, campusTotal]);

  const load = useCallback(async () => {
    try {
      const res = await fetch(ENDPOINT, { cache: 'no-store' });
      if (!res.ok) throw new Error(String(res.status));
      const next = (await res.json()) as SoulCount;
      setFailures(0);
      setData(next);
      const prev = last.current;
      last.current = next;
      if (!prev) {
        // Al encender la TV el número sube desde cero.
        countTo({ total: next.total, campus: campusTotal(next) }, 2500);
        if (test) {
          const fake = { ...next, total: next.total - 3, campus: next.campus.map((c, i) => (i === 0 ? { ...c, total: c.total - 3 } : c)) };
          later(() => { cancelAnimationFrame(frame.current); show({ total: fake.total, campus: campusTotal(fake) }); celebrate(fake, next); }, 3500);
        }
        return;
      }
      if (next.total > prev.total) celebrate(prev, next);
      else if (next.total !== prev.total || campusTotal(next) !== campusTotal(prev)) countTo({ total: next.total, campus: campusTotal(next) }, 0);
    } catch {
      setFailures((n) => n + 1);
    }
  }, [celebrate, countTo, campusTotal, show, test]);

  useEffect(() => {
    reduced.current = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    void load();
    const poll = window.setInterval(() => void load(), POLL_MS);
    // Una TV encendida días seguidos: se recarga cada 6 horas para tomar la última versión.
    const reload = window.setTimeout(() => window.location.reload(), 6 * 60 * 60 * 1000);
    const pending = timers.current;
    return () => { window.clearInterval(poll); window.clearTimeout(reload); pending.forEach((t) => window.clearTimeout(t)); cancelAnimationFrame(frame.current); };
  }, [load]);

  // Botón de pantalla completa: solo en el navegador y mientras no lo esté (se decide después de montar).
  const [canFullscreen, setCanFullscreen] = useState(false);
  useEffect(() => {
    const sync = () => setCanFullscreen(!!document.fullscreenEnabled && !document.fullscreenElement);
    sync();
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, []);

  // Pantalla siempre encendida y sin cursor cuando nadie mueve el mouse.
  useEffect(() => {
    let lock: { release?: () => Promise<void> } | null = null;
    const keepAwake = async () => { try { lock = await (navigator as any).wakeLock?.request('screen'); } catch { /* la TV puede no permitirlo */ } };
    void keepAwake();
    const onVisible = () => { if (document.visibilityState === 'visible') void keepAwake(); };
    document.addEventListener('visibilitychange', onVisible);
    let t = window.setTimeout(() => setIdle(true), 3000);
    const onMove = () => { setIdle(false); window.clearTimeout(t); t = window.setTimeout(() => setIdle(true), 3000); };
    window.addEventListener('mousemove', onMove);
    return () => { document.removeEventListener('visibilitychange', onVisible); window.removeEventListener('mousemove', onMove); window.clearTimeout(t); void lock?.release?.(); };
  }, []);

  const campus = data ? findCampus(data.campus, campusParam) : undefined;
  const year = data?.desde?.slice(0, 4) ?? '2020';
  const updated = data ? new Date(data.actualizado).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' }) : null;

  return (
    <main className={s.screen} data-idle={idle || undefined} data-counting={counting || undefined} aria-live="polite">
      <p className={s.brand}>ARM GLOBAL</p>
      {!idle && canFullscreen && (
        <button type="button" className={s.fullscreen} onClick={() => void document.documentElement.requestFullscreen?.()}>Pantalla completa</button>
      )}
      <h1 className={s.title}>Personas que han recibido a Jesús</h1>
      <p className={s.number} aria-label={data ? `${formatCount(data.total)} personas` : 'Cargando'}>{data ? formatCount(shown.total) : '—'}</p>
      <p className={s.since}>Desde {year} · todos los campus de ARM Global</p>
      {campus && <p className={s.campus}>Campus {campus.nombre}: <strong>{formatCount(shown.campus)}</strong></p>}
      <p className={s.footer}>
        {updated && <span>Actualizado {updated}</span>}
        {failures >= 2 && <span className={s.offline}>Sin conexión · reintentando</span>}
      </p>
      {party && (
        <div key={party.key} className={s.party} role="status">
          <div className={s.rays} aria-hidden="true" />
          <div className={s.glow} aria-hidden="true" />
          <JesusLight />
          <p className={s.plus}>+{formatCount(party.delta)}</p>
          <p className={s.phrase}>{celebrationText(party.delta)}</p>
          {party.campus.length > 0 && <p className={s.where}>{party.campus.slice(0, 4).join(' · ')}</p>}
        </div>
      )}
    </main>
  );
}
