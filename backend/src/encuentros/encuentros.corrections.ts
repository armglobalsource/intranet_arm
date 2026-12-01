// Correcciones del equipo de Estadísticas sobre reportes ya subidos: se guarda qué cambió,
// quién lo cambió y cuándo, para que el campus no tenga que reenviar el reporte y el cambio quede a la vista.

export interface Cambio { campo: string; antes: number | string | null; despues: number | string | null }
export interface Correccion { por: { uid: number | string; email: string }; fecha: string; cambios: Cambio[] }

const TEXTOS = ['fecha', 'encuentro', 'modalidad', 'predicador', 'mensaje', 'lideres', 'adm', 'eventoNombre', 'eventoDesc'] as const;
/** Máximo de correcciones guardadas por reporte (las más recientes). */
export const MAX_CORRECCIONES = 30;

const asNumber = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const asText = (v: unknown) => (v == null ? null : String(v));

/** Diferencias entre el reporte guardado y los datos nuevos (solo lo que de verdad cambió). */
export function correctionDiff(current: any, next: any): Cambio[] {
  const cambios: Cambio[] = [];
  const num = (campo: string, antes: unknown, despues: unknown) => {
    const a = asNumber(antes), d = asNumber(despues);
    if (a !== d) cambios.push({ campo, antes: a, despues: d });
  };
  for (const group of ['asistencia', 'voluntarios'] as const) {
    if (next[group] === undefined) continue;
    const keys = new Set([...Object.keys(current[group] ?? {}), ...Object.keys(next[group] ?? {})]);
    for (const k of keys) num(`${group}.${k}`, current[group]?.[k], next[group]?.[k]);
  }
  if (next.presencial !== undefined) num('presencial.acepto', current.presencial?.acepto, next.presencial?.acepto);
  if (next.online !== undefined) {
    num('online.acepto', current.online?.acepto, next.online?.acepto);
    num('online.espectadores', current.online?.espectadores, next.online?.espectadores);
  }
  if (next.nuevos !== undefined) num('nuevos', current.nuevos, next.nuevos);
  for (const k of TEXTOS) {
    if (next[k] === undefined) continue;
    const a = asText(current[k]) ?? '', d = asText(next[k]) ?? '';
    if (a.trim() !== d.trim()) cambios.push({ campo: k, antes: a || null, despues: d || null });
  }
  return cambios;
}

/** Agrega la corrección al historial del reporte; devuelve null si no hubo cambios. */
export function withCorrection(current: any, next: any, por: Correccion['por'], fecha = new Date().toISOString()): Correccion[] | null {
  const cambios = correctionDiff(current, next);
  if (!cambios.length) return null;
  const previas: Correccion[] = Array.isArray(current.correcciones) ? current.correcciones : [];
  return [...previas, { por, fecha, cambios }].slice(-MAX_CORRECCIONES);
}
