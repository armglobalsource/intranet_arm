import { Suspense } from 'react';
import { SoulCounterScreen } from '@/components/soul-counter/SoulCounterScreen';

export const metadata = { title: 'Contador de almas' };

/** Pantalla pública para las TV de los campus: /contador, /contador?campus=santiago, /contador?prueba=1 */
export default function SoulCounterPage() {
  return <Suspense fallback={null}><SoulCounterScreen /></Suspense>;
}
