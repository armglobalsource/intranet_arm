import type { Row } from '@/types/ficha';

// Keep existing assignments in escena; VIO is a separate visual block.
export const isVioRow = (row: Row) => /^v\.?\s*i\.?\s*o\.?$/i.test(row.label.trim());

export function fichaBlockOrder(saved: string[] = []) {
  const defaults = ['pastoral', 'responsables', 'streaming', 'produccion', 'media', 'anuncios', 'vio', 'worship', 'horarios', 'voluntarios'];
  const order = saved.filter((id, i) => defaults.includes(id) && saved.indexOf(id) === i);
  const result = [...order, ...defaults.filter(id => !order.includes(id))];
  if (!order.includes('vio')) {
    result.splice(result.indexOf('vio'), 1);
    result.splice(result.indexOf('worship'), 0, 'vio');
  }
  return result;
}
