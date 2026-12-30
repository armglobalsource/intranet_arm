/** Confeti con la paleta de armglobal.org. La librería se descarga recién al celebrar. */
const COLORS = ['#e17b5f', '#ebb6a7', '#fff9f4', '#2c5e4d', '#96523f', '#e9ded3'];

/** Lanza confeti desde el centro de `source`. Respeta «reducir movimiento» del sistema. */
export async function throwConfetti(source: Element, size: 'burst' | 'pop' = 'burst') {
  const rect = source.getBoundingClientRect();
  const origin = { x: (rect.left + rect.width / 2) / window.innerWidth, y: (rect.top + rect.height / 2) / window.innerHeight };
  const { default: confetti } = await import('canvas-confetti');
  const base = { origin, colors: COLORS, disableForReducedMotion: true, zIndex: 60 };
  if (size === 'pop') {
    void confetti({ ...base, particleCount: 26, spread: 360, startVelocity: 16, ticks: 70, scalar: 0.8 });
    return;
  }
  void confetti({ ...base, particleCount: 70, angle: 60, spread: 70, startVelocity: 42 });
  void confetti({ ...base, particleCount: 70, angle: 120, spread: 70, startVelocity: 42 });
}
