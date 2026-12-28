// Reporte semanal del equipo de Conexión: personas nuevas de cada encuentro, cómo
// llegaron, Paso 1 y Paso 2. El equipo lo ingresa, el administrador del campus lo
// sube y desde ahí se muestra junto a los reportes generales del mismo campus.
// Aquí viven solo las reglas (sin base de datos).

import { hasPermission } from '../common/permissions';
import { DAYS, encuentroName, hhmm } from '../encuentros/encuentros.pending';
import { canReview } from '../encuentros/encuentros.review';
import { sameEncuentroLabel, type RecordUser } from '../encuentros/encuentros.scope';
import { shiftDay, validDay } from '../estadisticas/statistics-range';

export const GRUPOS = ['hombre', 'mujer', 'joven', 'nino'] as const;
export type Grupo = typeof GRUPOS[number];
export const VIAS = ['amigos_familia', 'redes_sociales', 'grupo_pequeno', 'regalo_mil_sonrisas', 'otro'] as const;
export type Via = typeof VIAS[number];
export type EstadoConexion = 'borrador' | 'enviado' | 'observado' | 'subido';

export interface PersonaNueva { grupo: Grupo; via: Via; nombre?: string; detalle?: string }
export interface EncuentroConexion { fecha: string; encuentro: string; sinNuevos: boolean; nuevos: PersonaNueva[] }
export interface TotalesConexion { nuevos: number; grupos: Record<Grupo, number>; vias: Record<Via, number>; paso1: number; paso2: number }
export interface CampusConexion { id: number; name: string; adminIds?: unknown; schedules?: { dia: string; hora: string; fichaType?: string }[] }

// ── Permisos ────────────────────────────────────────────────────────────────

const own = (user: RecordUser, campusId: unknown) => user.campusId != null && String(user.campusId) === String(campusId);

/** Ingresa el reporte: quien tiene «Ingresar el reporte de Conexión», solo en su campus. */
export function canReport(user: RecordUser, campus: { id: number | string }): boolean {
  const perms = user.permissions ?? [];
  return perms.includes('*') || (hasPermission(perms, 'conexion:report') && own(user, campus.id));
}
/** Aprueba el reporte: el administrador del campus o quien tiene «Aprobar los reportes de Conexión», solo en su campus. */
export function canApprove(user: RecordUser, campus: { id: number | string; adminIds?: unknown }): boolean {
  return canReview(user, campus) || (hasPermission(user.permissions ?? [], 'conexion:review') && own(user, campus.id));
}
/** Nombres y detalles son datos personales: solo el equipo de Conexión y el administrador del campus. */
export const canSeeNames = (user: RecordUser, campus: { id: number | string; adminIds?: unknown }) => canReport(user, campus) || canApprove(user, campus);
/** Cifras: además, quien ve las estadísticas de ese campus o de todos. */
export function canSeeTotals(user: RecordUser, campus: { id: number | string; adminIds?: unknown }): boolean {
  const perms = user.permissions ?? [];
  return canSeeNames(user, campus) || hasPermission(perms, 'estadisticas:viewAll') || (hasPermission(perms, 'estadisticas:view') && own(user, campus.id));
}
/** Igual que en los encuentros: lo subido solo lo modifica quien revisa. Devuelve el motivo, o null si puede. */
export function editDenied(user: RecordUser, campus: CampusConexion, estado: EstadoConexion | null): string | null {
  if (canApprove(user, campus)) return null;
  if (!canReport(user, campus)) return 'No puedes ingresar el reporte de Conexión de este campus';
  if (estado === 'subido') return 'Este reporte ya fue subido; solo quien aprueba en el campus puede modificarlo';
  return null;
}

// ── Semana y encuentros ─────────────────────────────────────────────────────

/** Encuentros de la semana según los horarios del campus. Los de oración tendrán su propio registro. */
export function encuentrosDeSemana(campus: CampusConexion, lunes: string): { fecha: string; encuentro: string }[] {
  return Array.from({ length: 7 }, (_, i) => shiftDay(lunes, i)).flatMap((fecha) => {
    const dia = DAYS[new Date(`${fecha}T12:00:00Z`).getUTCDay()];
    return (campus.schedules ?? [])
      .filter((s) => s.dia === dia && s.fichaType !== 'oracion')
      .map((s) => hhmm(s.hora)).filter((h): h is string => !!h).sort()
      .map((hora) => ({ fecha, encuentro: encuentroName(dia, hora) }));
  });
}

export const mismoEncuentro = (a: { fecha: string; encuentro: string }, b: { fecha?: string; encuentro?: string }) =>
  a.fecha === String(b.fecha ?? '').slice(0, 10) && sameEncuentroLabel(a.encuentro, b.encuentro);

const limpio = (v?: string) => (v ?? '').replace(/\s+/g, ' ').trim();

/** Ordena y limpia lo que llega del formulario, sin campos de más. */
export function normalizar(encuentros: EncuentroConexion[]): EncuentroConexion[] {
  return encuentros.map((e) => ({
    fecha: e.fecha, encuentro: limpio(e.encuentro), sinNuevos: e.sinNuevos && !e.nuevos.length,
    nuevos: e.nuevos.map((p) => ({ grupo: p.grupo, via: p.via, ...(limpio(p.nombre) && { nombre: limpio(p.nombre) }), ...(limpio(p.detalle) && { detalle: limpio(p.detalle) }) })),
  })).sort((a, b) => a.fecha.localeCompare(b.fecha) || a.encuentro.localeCompare(b.encuentro, 'es'));
}

/** Primer problema del reporte, o null. Al enviar exige además que no falte ningún encuentro. */
export function problema(campus: CampusConexion, lunes: string, hoy: string, r: {
  lideres: string; encuentros: EncuentroConexion[]; paso1: number | null; paso2: number | null;
}, enviar: boolean): string | null {
  if (lunes > hoy) return 'Esa semana todavía no empieza';
  const domingo = shiftDay(lunes, 6);
  // Un día de margen: un campus puede ir adelantado respecto de la hora de Chile.
  const limite = shiftDay(hoy, 1);
  for (const [i, e] of r.encuentros.entries()) {
    if (!validDay(e.fecha) || e.fecha < lunes || e.fecha > domingo) return `${e.encuentro}: la fecha no pertenece a esta semana`;
    if (r.encuentros.findIndex((o) => mismoEncuentro(o, e)) !== i) return `${e.encuentro} está repetido`;
    if (e.fecha > limite && (e.sinNuevos || e.nuevos.length)) return `${e.encuentro} todavía no ocurre`;
    const sinDetalle = e.nuevos.find((p) => p.via === 'otro' && !p.detalle);
    if (sinDetalle) return `${e.encuentro}: escribe cómo llegó cada persona marcada como «Otro»`;
  }
  if (!enviar) return null;
  const todos: (Pick<EncuentroConexion, 'fecha' | 'encuentro'> & Partial<EncuentroConexion>)[] = [...r.encuentros, ...encuentrosDeSemana(campus, lunes).filter((s) => !r.encuentros.some((e) => mismoEncuentro(s, e)))];
  if (!todos.length) return 'Agrega al menos un encuentro';
  const falta = todos.find((e) => !e.sinNuevos && !e.nuevos?.length);
  if (falta) return `Falta ${falta.encuentro} del ${falta.fecha.split('-').reverse().join('-')}: agrega a las personas nuevas o marca «Sin nuevos»`;
  if (!r.lideres.trim()) return 'Escribe quiénes lideraron la semana';
  if (r.paso1 == null || r.paso2 == null) return 'Completa Paso 1 y Paso 2 (puede ser 0)';
  return null;
}

// ── Cifras ──────────────────────────────────────────────────────────────────

const ceros = <K extends string>(keys: readonly K[]) => Object.fromEntries(keys.map((k) => [k, 0])) as Record<K, number>;
export const sinTotales = (): TotalesConexion => ({ nuevos: 0, grupos: ceros(GRUPOS), vias: ceros(VIAS), paso1: 0, paso2: 0 });

export function sumar(total: TotalesConexion, personas: PersonaNueva[], paso1 = 0, paso2 = 0): TotalesConexion {
  for (const p of personas) { total.nuevos += 1; total.grupos[p.grupo] += 1; total.vias[p.via] += 1; }
  total.paso1 += paso1; total.paso2 += paso2;
  return total;
}
export const totales = (r: { encuentros: EncuentroConexion[]; paso1: number | null; paso2: number | null }) =>
  sumar(sinTotales(), r.encuentros.flatMap((e) => e.nuevos), r.paso1 ?? 0, r.paso2 ?? 0);

/** Quita los datos personales para quien solo puede ver cifras. */
export const sinNombres = (encuentros: EncuentroConexion[]): EncuentroConexion[] =>
  encuentros.map((e) => ({ ...e, nuevos: e.nuevos.map(({ grupo, via }) => ({ grupo, via })) }));
