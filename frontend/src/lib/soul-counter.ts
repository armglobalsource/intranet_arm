/** Contador de almas: totales públicos de personas que han recibido a Jesús (reportes aprobados). */
export interface SoulCampus { id: number; nombre: string; slug: string; total: number }
export interface SoulCount { total: number; desde: string; campus: SoulCampus[]; actualizado: string }

/** La TV elige su campus con ?campus=santiago (o el número del campus). */
export function findCampus(list: SoulCampus[], param: string | null | undefined) {
  const p = String(param ?? '').trim().toLowerCase();
  if (!p) return undefined;
  return list.find((c) => c.slug === p || String(c.id) === p);
}

/** Cuánto subió el total y en qué campus, comparando dos lecturas. */
export function increments(prev: SoulCount, next: SoulCount) {
  const before = new Map(prev.campus.map((c) => [c.id, c.total]));
  const campus = next.campus
    .map((c) => ({ nombre: c.nombre, delta: c.total - (before.get(c.id) ?? 0) }))
    .filter((c) => c.delta > 0)
    .sort((a, b) => b.delta - a.delta);
  return { delta: next.total - prev.total, campus };
}

/** «16.398» como se lee en Chile. */
export const formatCount = (n: number) => Math.round(n).toLocaleString('es-CL');

/** Frase de la celebración: «¡12 personas más recibieron a Jesús!». */
export function celebrationText(delta: number) {
  return delta === 1 ? '¡Una persona más recibió a Jesús!' : `¡${formatCount(delta)} personas más recibieron a Jesús!`;
}
