import { describe, expect, it } from 'vitest';
import { fichaBlockOrder, isVioRow } from './ficha-presentation';
import type { Row } from '@/types/ficha';

describe('presentación de VIO', () => {
  it('reconoce VIO sin confundirlo con otras voces', () => {
    for (const label of ['VIO', ' vio ', 'V.I.O.']) expect(isVioRow({ label } as Row)).toBe(true);
    for (const label of ['Voz 1', 'Violín', 'Piano']) expect(isVioRow({ label } as Row)).toBe(false);
  });
  it('inserta VIO junto a Worship en fichas anteriores sin cambiar el orden existente', () => {
    const saved = ['horarios', 'worship', 'pastoral'];
    expect(fichaBlockOrder(saved).slice(0, 4)).toEqual(['horarios', 'vio', 'worship', 'pastoral']);
    expect(saved).toEqual(['horarios', 'worship', 'pastoral']);
  });
  it('conserva una posición personalizada sin duplicar bloques', () => {
    expect(fichaBlockOrder(['vio', 'pastoral', 'vio', 'worship', 'invalid']).slice(0, 3)).toEqual(['vio', 'pastoral', 'worship']);
  });
});
