import { describe, expect, it } from 'vitest';
import { alternar, asignacionesDe, candidatos, iguales, nombreDeSemana, ordenEn, turnosDe, type PersonaRegistrada, type Planilla } from './voluntarios';

const persona = (id: number, nombre: string, extra: Partial<PersonaRegistrada> = {}): PersonaRegistrada => ({ id, nombre, email: `${id}@x`, sirve: null, areas: [], equipos: [], ...extra });
const gente = [
  persona(1, 'Zoe', { sirve: 'yes', areas: ['Técnica'] }),
  persona(2, 'Ana', { sirve: 'yes', equipos: [{ id: 'k', nombre: 'Kids', rol: 'voluntario' }] }),
  persona(3, 'Bruno', { sirve: 'interested' }), persona(4, 'Carla'),
];

describe('personas para un equipo', () => {
  it('parte por quienes sirven en el área y no tienen equipo', () => {
    expect(candidatos(gente, { q: '', filtro: 'interesados', area: 'tecnica' }).map((p) => p.id)).toEqual([1, 3, 2]);
    expect(candidatos(gente, { q: '', filtro: 'sinEquipo' }).map((p) => p.id)).toEqual([3, 4, 1]);
  });
  it('al buscar mira a todo el campus, sin importar tildes', () => {
    expect(candidatos([...gente, persona(5, 'José')], { q: 'jose', filtro: 'interesados' }).map((p) => p.id)).toEqual([5]);
  });
});

describe('planilla semanal', () => {
  const e = (fecha: string) => ({ id: `${fecha}|Domingo_AM`, fecha, clave: 'Domingo_AM', etiqueta: 'Domingo AM', horas: '11:00' });
  const id = '2027-01-10|Domingo_AM';
  const p = (n: number, nombre: string, x: object = {}) => ({ id: n, nombre, rol: 'voluntario' as const, telefono: null, disponibilidad: {}, asignaciones: {}, otros: {}, ...x });
  const planilla: Planilla = {
    equipo: { id: 'k', nombre: 'Kids' }, campus: { id: 1, nombre: 'Santiago' }, semana: { desde: '2027-01-04', hasta: '2027-01-10' }, hoy: '2027-01-04', puede: { editar: true }, convocatoria: null,
    encuentros: [e('2027-01-10')],
    personas: [p(1, 'No', { disponibilidad: { [id]: false } }), p(2, 'Nada'), p(3, 'Puede', { disponibilidad: { [id]: true } }), p(4, 'Sirve', { asignaciones: { [id]: { estado: 'confirmado', motivo: null } } }), { ...p(5, 'Se fue'), rol: null }],
  };
  it('ordena por quién puede servir y oculta a quien ya no está', () => expect(ordenEn(planilla, id).map((x) => x.id)).toEqual([4, 3, 2, 1]));
  it('marca y desmarca turnos', () => {
    const inicial = turnosDe(planilla), otra = alternar(inicial, 3, id);
    expect(asignacionesDe(planilla, otra)).toEqual([{ personaId: 3, fecha: '2027-01-10', clave: 'Domingo_AM' }, { personaId: 4, fecha: '2027-01-10', clave: 'Domingo_AM' }]);
    expect(iguales(inicial, otra)).toBe(false);
    expect(iguales(inicial, alternar(otra, 3, id))).toBe(true);
  });
  it('nombra las semanas respecto de hoy', () => {
    expect(['2026-12-28', '2027-01-04', '2027-01-11', '2027-01-18'].map((l) => nombreDeSemana(l, '2027-01-06'))).toEqual(['Semana anterior', 'Esta semana', 'Próxima semana', 'Semana']);
  });
});
