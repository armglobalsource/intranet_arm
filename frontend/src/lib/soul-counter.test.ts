import { describe, expect, it } from 'vitest';
import { celebrationText, findCampus, formatCount, increments, type SoulCount } from './soul-counter';

const count = (santiago: number, puente: number): SoulCount => ({
  total: santiago + puente, desde: '2020-01-01', actualizado: '2026-12-01T12:00:00Z',
  campus: [{ id: 1, nombre: 'Santiago', slug: 'santiago', total: santiago }, { id: 2, nombre: 'Puente Alto', slug: 'puente-alto', total: puente }],
});

describe('contador de almas', () => {
  it('encuentra el campus de la TV por nombre o número', () => {
    const list = count(10, 5).campus;
    expect(findCampus(list, 'puente-alto')?.nombre).toBe('Puente Alto');
    expect(findCampus(list, 'Santiago')?.id).toBe(1);
    expect(findCampus(list, '2')?.slug).toBe('puente-alto');
    expect(findCampus(list, 'miami')).toBeUndefined();
    expect(findCampus(list, '')).toBeUndefined();
  });

  it('dice cuánto subió y en qué campus, el mayor primero', () => {
    expect(increments(count(100, 50), count(103, 62))).toEqual({ delta: 15, campus: [{ nombre: 'Puente Alto', delta: 12 }, { nombre: 'Santiago', delta: 3 }] });
    // Una corrección a la baja no se celebra.
    expect(increments(count(100, 50), count(98, 50)).delta).toBe(-2);
  });

  it('escribe la cifra y la frase como se leen en Chile', () => {
    expect(formatCount(16398)).toBe('16.398');
    expect(celebrationText(1)).toBe('¡Una persona más recibió a Jesús!');
    expect(celebrationText(1200)).toBe('¡1.200 personas más recibieron a Jesús!');
  });
});
