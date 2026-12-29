/** Voluntarios: tipos de la API y reglas de presentación. */
import { lunesDe, sumarDias } from './conexion-report';

export const VOLUNTARIOS_ROOT = '/dashboard/voluntarios';
export type Nivel = 'total' | 'admin' | 'pastor' | 'lider';
export type RolEquipo = 'lider' | 'voluntario';
export type EstadoTurno = 'pendiente' | 'confirmado' | 'rechazado';
export type EstadoConvocatoria = 'borrador' | 'publicada';

export interface Encuentro { id: string; fecha: string; clave: string; etiqueta: string; horas: string }
export interface Inicio {
  hoy: string; semana: string; porResponder: number;
  equipos: { id: string; nombre: string; campusId: number; campus: string; rol: RolEquipo }[];
  campuses: { id: number; nombre: string; nivel: Nivel }[];
}
export interface PersonaEquipo { id: number; nombre: string; vigente: boolean; email: string | null; telefono: string | null }
export interface EquipoVoluntarios { id: string; nombre: string; area: string | null; lidero: boolean; lideres: PersonaEquipo[]; voluntarios: PersonaEquipo[] }
export interface CampusVoluntarios {
  campus: { id: number; nombre: string; conHorarios: boolean }; nivel: Nivel;
  puede: { administrar: boolean; nombrarResponsables: boolean };
  responsables: { admins: PersonaEquipo[]; pastores: PersonaEquipo[] };
  areas: { key: string; label: string }[];
  sinEquipo: { total: number; interesados: number } | null;
  equipos: EquipoVoluntarios[];
}
export interface PersonaRegistrada {
  id: number; nombre: string; email: string; sirve: 'yes' | 'not-now' | 'interested' | 'no' | null; areas: string[];
  equipos: { id: string; nombre: string; rol: RolEquipo }[];
}
export interface SemanaCampus {
  campus: { id: number; nombre: string; conHorarios: boolean }; semana: { desde: string; hasta: string }; nivel: Nivel;
  equipos: { id: string; nombre: string; area: string | null; estado: EstadoConvocatoria | null; personas: number; sirven: number; confirmados: number; pendientes: number; rechazados: number }[];
}
export interface PersonaPlanilla {
  id: number; nombre: string; rol: RolEquipo | null; telefono: string | null;
  disponibilidad: Record<string, boolean>; asignaciones: Record<string, { estado: EstadoTurno; motivo: string | null }>; otros: Record<string, string>;
}
export interface Planilla {
  equipo: { id: string; nombre: string }; campus: { id: number; nombre: string }; semana: { desde: string; hasta: string }; hoy: string;
  encuentros: Encuentro[]; puede: { editar: boolean }; personas: PersonaPlanilla[];
  convocatoria: { estado: EstadoConvocatoria; mensaje: string; version: number; pedida: string | null; publicada: string | null } | null;
}
export interface Convocado { id: string; encuentroId: string; fecha: string; etiqueta: string; horas: string; equipo: string; mensaje: string; estado: EstadoTurno; motivo: string | null }
export interface MiServicio {
  hoy: string; campus: { id: number; nombre: string } | null; equipos: { id: string; nombre: string; rol: RolEquipo }[];
  convocatorias: Convocado[]; semanas: { desde: string; hasta: string; encuentros: Encuentro[] }[]; disponibilidad: Record<string, boolean>;
}

export const NIVELES: Record<Nivel, string> = { total: 'Administras todos los campus', admin: 'Administras este campus', pastor: 'Pastoreas este campus', lider: 'Lideras equipos en este campus' };
export const SIRVE: Record<string, string> = { yes: 'Sirve', interested: 'Le interesa servir', 'not-now': 'Ahora no', no: 'No sirve' };

/** «3 ene»: corto y en español. */
export const diaCorto = (fecha: string) => new Date(`${fecha}T12:00:00Z`).toLocaleDateString('es-CL', { timeZone: 'UTC', day: 'numeric', month: 'short' });

export function nombreDeSemana(lunes: string, hoy: string) {
  const actual = lunesDe(hoy);
  return lunes === actual ? 'Esta semana' : lunes === sumarDias(actual, 7) ? 'Próxima semana' : lunes < actual ? 'Semana anterior' : 'Semana';
}

const normal = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
export type FiltroPersonas = 'interesados' | 'sinEquipo' | 'todas';
/** Personas para un equipo: primero quienes dijeron servir en su área y quienes todavía no tienen equipo. */
export function candidatos(personas: PersonaRegistrada[], { q, filtro, area }: { q: string; filtro: FiltroPersonas; area?: string }) {
  const term = normal(q), objetivo = area ? normal(area) : null;
  const enArea = (p: PersonaRegistrada) => !!objetivo && p.areas.some((a) => normal(a) === objetivo);
  return personas
    .filter((p) => (term ? normal(`${p.nombre} ${p.email}`).includes(term)
      : filtro === 'todas' || (filtro === 'sinEquipo' ? !p.equipos.length : p.sirve === 'yes' || p.sirve === 'interested')))
    .map((p) => ({ ...p, enArea: enArea(p) }))
    .sort((a, b) => Number(b.enArea) - Number(a.enArea) || Number(!b.equipos.length) - Number(!a.equipos.length) || a.nombre.localeCompare(b.nombre, 'es'));
}

const turno = (personaId: number, encuentroId: string) => `${personaId}|${encuentroId}`;
export const turnosDe = (p: Planilla) => new Set(p.personas.flatMap((x) => Object.keys(x.asignaciones).map((e) => turno(x.id, e))));
export const estaEn = (turnos: Set<string>, personaId: number, encuentroId: string) => turnos.has(turno(personaId, encuentroId));
export function alternar(turnos: Set<string>, personaId: number, encuentroId: string) {
  const next = new Set(turnos), key = turno(personaId, encuentroId);
  if (!next.delete(key)) next.add(key);
  return next;
}
export const asignacionesDe = (p: Planilla, turnos: Set<string>) =>
  p.encuentros.flatMap((e) => p.personas.filter((x) => estaEn(turnos, x.id, e.id)).map((x) => ({ personaId: x.id, fecha: e.fecha, clave: e.clave })));
export const iguales = (a: Set<string>, b: Set<string>) => a.size === b.size && Array.from(a).every((x) => b.has(x));

/** Orden de la planilla en un encuentro: convocados, los que pueden, sin respuesta y los que no pueden. */
export function ordenEn(p: Planilla, encuentroId: string) {
  const peso = (x: PersonaPlanilla) => (x.asignaciones[encuentroId] ? 0 : x.disponibilidad[encuentroId] === true ? 1 : x.disponibilidad[encuentroId] === undefined ? 2 : 3);
  return p.personas.filter((x) => x.rol || x.asignaciones[encuentroId]).sort((a, b) => peso(a) - peso(b) || a.nombre.localeCompare(b.nombre, 'es'));
}
