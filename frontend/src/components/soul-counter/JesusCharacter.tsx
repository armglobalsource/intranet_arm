// Jesús en estilo figura tierna (dibujo original en SVG): pelo y barba café, sonrisa,
// túnica blanca con banda roja «Jesús te ama» y brazos abiertos.
// Modos: «walk» camina (pasos, brazos que se balancean, saltito), «erase» camina borrando
// con la mano derecha, «hug» abre y cierra los brazos como un abrazo. Siempre parpadea.

import type { CSSProperties } from 'react';
import j from './jesus-character.module.css';

const SKIN = '#f6c9a4', SKIN_SHADE = '#e9ad86', HAIR = '#5b3a26', HAIR_DARK = '#4a2e1d';
const ROBE = '#f8f5f2', ROBE_SHADE = '#e6dfd8', SASH = '#d62839', SASH_DARK = '#b51f2e';

export type JesusMode = 'walk' | 'erase' | 'hug';

/** Posición, retraso, tamaño y color de cada corazón (fijos: la animación es igual cada vez). */
const HEARTS = [
  { x: 8, d: 0.2, s: 4.5, c: '#f43f5e' }, { x: 18, d: 1.6, s: 3, c: '#fde68a' }, { x: 27, d: 0.8, s: 5.5, c: '#fb7185' },
  { x: 36, d: 2.4, s: 3.5, c: '#ffffff' }, { x: 64, d: 0.5, s: 4, c: '#fb7185' }, { x: 72, d: 1.9, s: 6, c: '#f43f5e' },
  { x: 81, d: 1.1, s: 3.5, c: '#fde68a' }, { x: 90, d: 2.8, s: 5, c: '#f43f5e' }, { x: 46, d: 3.2, s: 3, c: '#fde68a' },
  { x: 56, d: 2.1, s: 4, c: '#ffffff' },
];

export function FloatingHearts() {
  return (
    <div className={j.hearts} aria-hidden="true">
      {HEARTS.map((h, i) => (
        <span key={i} className={j.heart} style={{ left: `${h.x}%`, animationDelay: `${h.d}s`, fontSize: `${h.s}vmin`, color: h.c } as CSSProperties}>♥</span>
      ))}
    </div>
  );
}

export function JesusCharacter({ mode = 'hug', className = '' }: { mode?: JesusMode; className?: string }) {
  return (
    <div className={`${j.wrap} ${j[mode]} ${className}`}>
      <svg className={j.svg} viewBox="0 0 300 380" role="img" aria-label="Jesús con los brazos abiertos">
        <ellipse className={j.shadow} cx="150" cy="368" rx="66" ry="8" fill="#000" opacity=".28" />
        <g className={j.bob}>
          {/* Brazos detrás de la túnica: la manga sale del hombro y termina en una mano redonda. */}
          <g className={j.armL}>
            <path d="M118 158 C96 158 74 148 58 130 L44 146 C58 170 84 190 114 198 Z" fill={ROBE} stroke={ROBE_SHADE} strokeWidth="2" strokeLinejoin="round" />
            <ellipse cx="45" cy="133" rx="14" ry="16" transform="rotate(-30 45 133)" fill={SKIN} />
            <circle cx="58" cy="122" r="6" fill={SKIN} />
          </g>
          <g className={j.armR}>
            <path d="M182 158 C204 158 226 148 242 130 L256 146 C242 170 216 190 186 198 Z" fill={ROBE} stroke={ROBE_SHADE} strokeWidth="2" strokeLinejoin="round" />
            {/* Borrador de pizarra en la mano: solo se ve mientras borra. */}
            <g className={j.eraser}>
              <rect x="240" y="96" width="34" height="44" rx="7" fill="#3b82f6" stroke="#1d4ed8" strokeWidth="2" />
              <rect x="240" y="126" width="34" height="14" rx="5" fill="#fef3c7" stroke="#e5d3a1" strokeWidth="2" />
            </g>
            <ellipse cx="255" cy="133" rx="14" ry="16" transform="rotate(30 255 133)" fill={SKIN} />
            <circle cx="242" cy="122" r="6" fill={SKIN} />
          </g>
          {/* Pies: se alternan al caminar. */}
          <rect className={j.footL} x="112" y="324" width="34" height="36" rx="14" fill={SKIN} />
          <rect className={j.footR} x="154" y="324" width="34" height="36" rx="14" fill={SKIN} />
          {/* Túnica y banda */}
          <path d="M96 178 C96 158 110 150 126 150 L174 150 C190 150 204 158 204 178 L210 322 C210 334 202 340 190 340 L110 340 C98 340 90 334 90 322 Z" fill={ROBE} stroke={ROBE_SHADE} strokeWidth="2" />
          <path d="M150 156 L150 336" stroke={ROBE_SHADE} strokeWidth="2" opacity=".6" />
          <g data-part="sash">
            <path d="M180 150 L205 168 L116 308 C110 316 100 314 94 304 Z" fill={SASH} stroke={SASH_DARK} strokeWidth="2" strokeLinejoin="round" />
            <text x="150" y="235" transform="rotate(-58 150 231)" textAnchor="middle" fontSize="15" fontWeight="800" fill="#fff" fontFamily="var(--font-display), system-ui, sans-serif">Jesús ♥ te ama</text>
          </g>
          {/* Cabeza: se inclina suave a los lados. */}
          <g className={j.head}>
            {/* Cabeza un poco más grande que el cuerpo, como una figura tierna. */}
            <g transform="translate(150 150) scale(1.12) translate(-150 -150)">
              <g data-part="hair">
                <path d="M92 112 C88 52 120 30 150 30 C180 30 212 52 208 112 L212 166 C200 176 186 170 182 160 L182 128 L118 128 L118 160 C114 170 100 176 88 166 Z" fill={HAIR} />
              </g>
              <ellipse cx="150" cy="104" rx="38" ry="42" fill={SKIN} />
              <path d="M110 92 C110 56 130 44 150 44 C170 44 190 56 190 92 C178 76 164 70 150 77 C136 70 122 76 110 92 Z" fill={HAIR} />
              {/* Barba alrededor de la boca, abierta en el centro para que la sonrisa se vea. */}
              <path d="M112 106 C112 150 132 166 150 166 C168 166 188 150 188 106 C184 118 176 124 168 124 C160 122 140 122 132 124 C124 124 116 118 112 106 Z" fill={HAIR} />
              <path d="M131 125 C138 146 162 146 169 125 C156 129 144 129 131 125 Z" fill="#fff" />
              <path d="M131 125 C138 146 162 146 169 125" fill="none" stroke={HAIR_DARK} strokeWidth="2" strokeLinecap="round" />
              <path d="M136 121 Q143 117 150 120 Q157 117 164 121 Q157 124 150 123 Q143 124 136 121 Z" fill={HAIR_DARK} />
              <path d="M127 87 Q135 80 144 85" stroke={HAIR} strokeWidth="3.5" strokeLinecap="round" fill="none" />
              <path d="M156 85 Q165 80 173 87" stroke={HAIR} strokeWidth="3.5" strokeLinecap="round" fill="none" />
              <g className={j.eyes}>
                <ellipse cx="136" cy="99" rx="5" ry="6" fill="#3a2418" />
                <ellipse cx="164" cy="99" rx="5" ry="6" fill="#3a2418" />
                <circle cx="137.8" cy="96.8" r="1.8" fill="#fff" />
                <circle cx="165.8" cy="96.8" r="1.8" fill="#fff" />
              </g>
              <ellipse cx="150" cy="110" rx="3.5" ry="2.5" fill={SKIN_SHADE} />
              <circle cx="122" cy="112" r="7.5" fill="#f08a8a" opacity=".4" />
              <circle cx="178" cy="112" r="7.5" fill="#f08a8a" opacity=".4" />
            </g>
          </g>
        </g>
      </svg>
    </div>
  );
}
