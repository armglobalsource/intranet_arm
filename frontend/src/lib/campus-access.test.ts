import { describe, expect, it } from 'vitest';
import { PERFILES, porCampus, todas, type PersonaCampus } from './campus-access';

const persona = (over: Partial<PersonaCampus>): PersonaCampus => ({ id: 1, nombre: 'Persona', email: 'a@x', campusId: 1, campus: 'Uno', rol: 'user', funciones: [], porRol: [], enPausa: false, ...over });
const campus = [{ id: 1, nombre: 'Uno' }, { id: 2, nombre: 'Dos' }, { id: 3, nombre: 'Tres' }];

describe('funciones por campus', () => {
  it('agrupa por campus, avisa si falta quien apruebe y nombra los que no tienen a nadie', () => {
    const r = porCampus({ campus, personas: [
      persona({ funciones: ['registrar', 'conexion'] }), persona({ id: 2, porRol: ['aprobarConexion'] }),
      persona({ id: 3, campusId: 2, funciones: ['registrar', 'aprobar'] }), persona({ id: 4, campusId: null }),
    ] });
    expect(r.conGente.map((g) => [g.nombre, g.gente.length, g.falta])).toEqual([['Uno', 2, ['Falta quién apruebe los encuentros.']], ['Dos', 1, []]]);
    expect(r.sinGente).toEqual(['Tres']);
    expect(r.sinCampus.map((p) => p.id)).toEqual([4]);
  });
  it('las funciones en pausa no cuentan; las del rol sí', () => {
    expect(todas(persona({ enPausa: true, funciones: ['registrar'], porRol: ['ver'] }))).toEqual(['ver']);
  });
  it('quien lidera registra pero no aprueba', () => {
    expect(PERFILES[0].funciones).toEqual(['registrar']);
  });
});
