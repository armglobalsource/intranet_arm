// Reporte semanal del equipo de Conexión: etiquetas y cuentas que usa la pantalla.
// El servidor vuelve a validar y a sumar todo.

export const GRUPOS = [
  { key: 'hombre', label: 'Hombre', plural: 'Hombres' },
  { key: 'mujer', label: 'Mujer', plural: 'Mujeres' },
  { key: 'joven', label: 'Joven', plural: 'Jóvenes' },
  { key: 'nino', label: 'Niño o niña', plural: 'Niños' },
] as const;
export const VIAS = [
  { key: 'amigos_familia', label: 'Amigos o familia', hint: '¿Quién le invitó? Ej: una amiga' },
  { key: 'redes_sociales', label: 'Redes sociales', hint: 'Ej: Instagram' },
  { key: 'grupo_pequeno', label: 'Grupo pequeño', hint: '¿Cuál?' },
  { key: 'regalo_mil_sonrisas', label: 'Un Regalo Mil Sonrisas', hint: '¿En qué lugar?' },
  { key: 'otro', label: 'Otro', hint: 'Cuéntanos cómo llegó' },
] as const;
export type Grupo = typeof GRUPOS[number]['key'];
export type Via = typeof VIAS[number]['key'];
export type EstadoConexion = 'borrador' | 'enviado' | 'observado' | 'subido';
export const ESTADO_CONEXION: Record<EstadoConexion, string> = { borrador: 'En curso', enviado: 'Por revisar', observado: 'Por corregir', subido: 'Subido' };

export interface PersonaNueva { grupo: Grupo; via: Via; nombre?: string; detalle?: string }
export interface EncuentroConexion { fecha: string; encuentro: string; sinNuevos: boolean; nuevos: PersonaNueva[] }
export interface TotalesConexion { nuevos: number; grupos: Record<Grupo, number>; vias: Record<Via, number>; paso1: number; paso2: number }

export const listo = (e: EncuentroConexion) => e.sinNuevos || e.nuevos.length > 0;
export const mismoEncuentro = (a: { fecha: string; encuentro: string }, b: { fecha: string; encuentro: string }) => a.fecha === b.fecha && a.encuentro === b.encuentro;

/** Los encuentros de la agenda, con lo ya guardado encima, más los que se agregaron a mano. */
export function unirEncuentros(agenda: { fecha: string; encuentro: string }[], guardados: EncuentroConexion[]): EncuentroConexion[] {
  return [
    ...agenda.map((a) => guardados.find((g) => mismoEncuentro(a, g)) ?? { ...a, sinNuevos: false, nuevos: [] }),
    ...guardados.filter((g) => !agenda.some((a) => mismoEncuentro(a, g))),
  ].sort((a, b) => a.fecha.localeCompare(b.fecha) || a.encuentro.localeCompare(b.encuentro, 'es'));
}

export function contar(encuentros: EncuentroConexion[]) {
  const personas = encuentros.flatMap((e) => e.nuevos);
  return {
    nuevos: personas.length,
    grupos: GRUPOS.map((g) => ({ ...g, total: personas.filter((p) => p.grupo === g.key).length })),
    vias: VIAS.map((v) => ({ ...v, total: personas.filter((p) => p.via === v.key).length })).filter((v) => v.total > 0).sort((a, b) => b.total - a.total),
  };
}

// ── Semanas ─────────────────────────────────────────────────────────────────

export function sumarDias(fecha: string, dias: number) {
  const d = new Date(`${fecha}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}
export const lunesDe = (fecha: string) => sumarDias(fecha, -((new Date(`${fecha}T12:00:00Z`).getUTCDay() + 6) % 7));
/** De lunes a miércoles se suele completar la semana que terminó; desde el jueves, la que está en curso. */
export function semanaInicial(hoy: string) {
  const lunes = lunesDe(hoy);
  return hoy < sumarDias(lunes, 3) ? sumarDias(lunes, -7) : lunes;
}
export function rangoSemana(lunes: string) {
  const f = (fecha: string, o: Intl.DateTimeFormatOptions) => new Date(`${fecha}T12:00:00Z`).toLocaleDateString('es-CL', { timeZone: 'UTC', ...o });
  const domingo = sumarDias(lunes, 6);
  const mismoMes = lunes.slice(0, 7) === domingo.slice(0, 7);
  return `${f(lunes, mismoMes ? { day: 'numeric' } : { day: 'numeric', month: 'short' })} al ${f(domingo, { day: 'numeric', month: 'short', year: 'numeric' })}`;
}
export function nombreSemana(lunes: string, hoy: string) {
  const actual = lunesDe(hoy);
  return lunes === actual ? 'Esta semana' : lunes === sumarDias(actual, -7) ? 'Semana pasada' : 'Semana';
}
/** «Encuentro Domingo 11:00 hrs» → «Domingo 11:00». El nombre completo se guarda igual. */
export const nombreCorto = (encuentro: string) => encuentro.replace(/^Encuentro\s+/i, '').replace(/\s*hrs\.?$/i, '');
