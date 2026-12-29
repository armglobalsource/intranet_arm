// Voluntarios: quién administra qué y qué encuentros tiene cada semana. Solo reglas, sin base de datos.
//   · Administrador del sistema: todos los campus; nombra administradores y pastores de campus.
//   · Administrador de campus: crea equipos en su campus y asigna líderes y voluntarios.
//   · Pastor de campus: consulta los equipos y la convocatoria de su campus.
//   · Líder de equipo: pide disponibilidad y convoca a los voluntarios de sus equipos.
//   · Voluntario: informa cuándo puede y responde sus convocatorias.

import { buildEncounters } from '../disponibilidad/postgres-availability';
import { shiftDay } from '../estadisticas/statistics-range';

export interface VoluntariosUser { sub: number | string; campusId?: number | string | null; permissions?: string[] }
export interface CampusVoluntarios { id: number; name: string; adminIds?: unknown; pastorIds?: unknown; schedules?: any[] | null; isActive?: boolean | null }
export type Nivel = 'total' | 'admin' | 'pastor' | 'lider';

const incluye = (ids: unknown, id: unknown) => Array.isArray(ids) && ids.map(String).includes(String(id));

/** Nivel más alto de la persona en un campus, o null si no gestiona nada ahí. */
export function nivelEn(user: VoluntariosUser, campus: CampusVoluntarios, lidera: boolean): Nivel | null {
  if ((user.permissions ?? []).includes('*')) return 'total';
  if (incluye(campus.adminIds, user.sub)) return 'admin';
  if (incluye(campus.pastorIds, user.sub)) return 'pastor';
  return lidera ? 'lider' : null;
}
export const administra = (nivel: Nivel | null) => nivel === 'total' || nivel === 'admin';
/** Ve todos los equipos del campus; el líder solo ve los suyos. */
export const veTodo = (nivel: Nivel | null) => administra(nivel) || nivel === 'pastor';

export interface Encuentro { id: string; fecha: string; clave: string; etiqueta: string; horas: string }
export const encuentroId = (fecha: string, clave: string) => `${fecha}|${clave}`;

/** Etiqueta ISO («2027-W01») de la semana que empieza ese lunes: el año es el de su jueves. */
export function semanaIso(lunes: string) {
  const jueves = shiftDay(lunes, 3), year = jueves.slice(0, 4);
  const dias = Math.round((Date.parse(`${jueves}T12:00:00Z`) - Date.parse(`${year}-01-01T12:00:00Z`)) / 86_400_000);
  return `${year}-W${String(Math.floor(dias / 7) + 1).padStart(2, '0')}`;
}

/** Encuentros de la semana según los horarios del campus; los de un mismo bloque (AM, PM) son un solo turno. */
export function encuentrosDe(campus: CampusVoluntarios, lunes: string): Encuentro[] {
  return buildEncounters(campus.schedules ?? [], semanaIso(lunes)).map((e) => {
    const fecha = e.encounterDate.toISOString().slice(0, 10);
    return { id: encuentroId(fecha, e.scheduleKey), fecha, clave: e.scheduleKey, etiqueta: `${e.dia} ${e.bloque ?? e.hora}`, horas: e.hora };
  });
}

/** «domingo 3 de enero» para los avisos. */
export const fechaLarga = (fecha: string) =>
  new Intl.DateTimeFormat('es-CL', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${fecha}T12:00:00Z`)).replace(',', '');
