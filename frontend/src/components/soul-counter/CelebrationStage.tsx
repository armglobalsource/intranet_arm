'use client';

// Escenario de la celebración, animado con una sola línea de tiempo GSAP (10 s, igual que PARTY_MS):
//   0–1,8 s  Jesús entra caminando hasta el número.
//   1,8–4 s  lo cruza con el borrador: el número viejo se borra detrás de su mano, queda escrito
//            el nuevo y sale polvo de tiza.
//   4–7 s    el número nuevo late, Jesús salta de alegría (aplasta al caer), confeti y destellos,
//            y la leyenda entra palabra por palabra.
//   7–10 s   sale caminando por la derecha.
// Los modos del personaje (caminar, borrar, abrazar) los cambia la pantalla con sus propios tiempos.

import { useLayoutEffect, useRef, type RefObject } from 'react';
import gsap from 'gsap';
import { formatCount } from '@/lib/soul-counter';
import { JesusCharacter, type JesusMode } from './JesusCharacter';
import s from './soul-counter.module.css';

const DUST = 36;
const CONFETTI_COLORS = ['#fde68a', '#f59e0b', '#d62839', '#ffffff', '#fb7185', '#facc15'];
const CONFETTI = Array.from({ length: 70 }, (_, i) => ({ color: CONFETTI_COLORS[i % CONFETTI_COLORS.length], round: i % 4 === 0 }));
/** Destellos alrededor del número (posición en % del número). */
const SPARKLES = [[-4, 10], [8, -18], [30, -24], [52, -20], [74, -24], [96, -14], [104, 30], [96, 96], [70, 108], [40, 110], [10, 104], [-6, 64]];

export function CelebrationStage({ from, to, mode, captionRef }: { from: number; to: number; mode: JesusMode; captionRef: RefObject<HTMLElement> }) {
  const stage = useRef<HTMLDivElement>(null);
  const oldN = useRef<HTMLParagraphElement>(null);
  const newN = useRef<HTMLParagraphElement>(null);
  const walker = useRef<HTMLDivElement>(null);
  const dust = useRef<HTMLDivElement>(null);
  const sparkles = useRef<HTMLDivElement>(null);
  const confetti = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const box = stage.current!, man = walker.current!, caption = captionRef.current;
    const w = box.offsetWidth, h = box.offsetHeight, vw = window.innerWidth, R = gsap.utils.random;
    let ctx: gsap.Context;
    ctx = gsap.context(() => {
      const tl = gsap.timeline();
      tl.set(oldN.current, { clipPath: 'inset(-30% -20% -30% -20%)' }, 0)
        .set(newN.current, { clipPath: 'inset(-30% 100% -30% 0%)' }, 0)
        .set(man, { x: -0.3 * vw, xPercent: -85, transformOrigin: '50% 100%' }, 0);
      if (caption) tl.set(caption, { autoAlpha: 0 }, 0);

      // Pelo y banda se mecen todo el tiempo (movimiento secundario).
      gsap.to(man.querySelector('[data-part=hair]'), { rotation: 2.5, svgOrigin: '150 70', duration: 0.34, yoyo: true, repeat: -1, ease: 'sine.inOut' });
      gsap.to(man.querySelector('[data-part=sash]'), { skewX: 4, svgOrigin: '190 158', duration: 0.42, yoyo: true, repeat: -1, ease: 'sine.inOut' });

      // Entra caminando.
      tl.to(man, { x: 0, duration: 1.8, ease: 'none' }, 0);

      // Cruza el número borrando: su mano marca la línea entre el número viejo y el nuevo.
      let lastDust = 0, next = 0;
      const dots = Array.from(dust.current!.children) as HTMLElement[];
      const emitDust = () => {
        const t = tl.time();
        if (t - lastDust < 0.035) return;
        lastDust = t;
        const dot = dots[next++ % dots.length], hx = Number(gsap.getProperty(man, 'x'));
        ctx.add(() => gsap.fromTo(dot,
          { x: hx, y: h * R(0.15, 0.85), autoAlpha: R(0.6, 1), scale: R(0.6, 1.4) },
          { x: hx - R(20, 110), y: `+=${R(40, 170)}`, autoAlpha: 0, scale: 0.2, duration: R(0.6, 1.3), ease: 'power1.out' }));
      };
      tl.to(man, { x: w, duration: 2.2, ease: 'none', onUpdate: emitDust }, 1.8)
        .to(oldN.current, { clipPath: 'inset(-30% -20% -30% 100%)', duration: 2.2, ease: 'none' }, 1.8)
        .to(newN.current, { clipPath: 'inset(-30% -20% -30% -20%)', duration: 2.2, ease: 'none' }, 1.8);

      // Terminó: el número late, Jesús se hace a un lado y salta de alegría.
      tl.fromTo(newN.current, { scale: 1 }, { scale: 1.08, duration: 0.22, ease: 'power2.out', yoyo: true, repeat: 1, transformOrigin: '50% 55%' }, 4.0)
        .to(man, { xPercent: -25, duration: 0.5, ease: 'power2.inOut' }, 4.0)
        .to(man, { y: -h * 0.35, duration: 0.28, ease: 'power2.out' }, 4.05)
        .to(man, { y: 0, duration: 0.26, ease: 'power2.in' }, 4.33)
        .fromTo(man, { scaleX: 1.12, scaleY: 0.85 }, { scaleX: 1, scaleY: 1, duration: 0.7, ease: 'elastic.out(1, 0.4)' }, 4.59);

      // Confeti desde el número: sube rápido y cae girando.
      const rect = box.getBoundingClientRect(), cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
      for (const piece of Array.from(confetti.current!.children) as HTMLElement[]) {
        const angle = R(-Math.PI, 0), power = R(0.35, 1);
        tl.set(piece, { x: cx + R(-rect.width / 3, rect.width / 3), y: cy, rotation: R(0, 360), autoAlpha: 1 }, 4.0)
          .to(piece, { x: `+=${Math.cos(angle) * vw * 0.45 * power}`, y: `+=${Math.sin(angle) * window.innerHeight * 0.5 * power}`, rotation: `+=${R(-360, 360)}`, duration: R(0.5, 0.8), ease: 'power2.out' }, 4.0)
          .to(piece, { y: `+=${window.innerHeight * R(0.6, 1)}`, x: `+=${R(-90, 90)}`, rotation: `+=${R(-540, 540)}`, rotationX: `+=${R(180, 720)}`, duration: R(1.8, 2.8), ease: 'power1.in' }, '>-0.05')
          .to(piece, { autoAlpha: 0, duration: 0.4 }, '>-0.4');
      }

      // Destellos alrededor del número.
      tl.fromTo(sparkles.current!.children, { scale: 0, autoAlpha: 0, rotation: -90 },
        { scale: 1, autoAlpha: 1, rotation: 0, duration: 0.35, ease: 'back.out(3)', stagger: { each: 0.07, from: 'random' }, yoyo: true, repeat: 3, repeatDelay: 0.15 }, 4.0);

      // Leyenda: «+N», la frase y el campus entran con rebote, uno tras otro.
      if (caption) {
        tl.set(caption, { autoAlpha: 1 }, 4.1)
          .from(caption.children, { y: 36, autoAlpha: 0, scale: 0.6, stagger: 0.14, duration: 0.7, ease: 'back.out(2.2)' }, 4.1)
          .to(caption, { autoAlpha: 0, duration: 0.5 }, 9.4);
      }

      // Sale caminando.
      tl.to(man, { x: w + 0.45 * vw, duration: 3, ease: 'power1.in' }, 7.0);
    }, stage);
    return () => ctx.revert();
  }, [captionRef]);

  return (
    <div ref={stage} className={s.swap}>
      {/* El número viejo se borra a medida que pasa Jesús; detrás queda escrito el nuevo. */}
      <p ref={oldN} className={`${s.number} ${s.oldNumber}`} aria-hidden="true">{formatCount(from)}</p>
      <p ref={newN} className={`${s.number} ${s.newNumber}`} aria-label={`${formatCount(to)} personas`}>{formatCount(to)}</p>
      <div ref={dust} className={s.dust} aria-hidden="true">{Array.from({ length: DUST }, (_, i) => <span key={i} />)}</div>
      <div ref={sparkles} className={s.sparkles} aria-hidden="true">
        {SPARKLES.map(([x, y], i) => <span key={i} style={{ left: `${x}%`, top: `${y}%` }}>✦</span>)}
      </div>
      <div ref={walker} className={s.walker}><JesusCharacter mode={mode} /></div>
      <div ref={confetti} className={s.confetti} aria-hidden="true">
        {CONFETTI.map((c, i) => <span key={i} style={{ background: c.color, borderRadius: c.round ? '50%' : '2px' }} />)}
      </div>
    </div>
  );
}
