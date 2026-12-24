import type { Metadata } from 'next';
import { BajaMailing } from '@/components/mailing/BajaMailing';

export const metadata: Metadata = { title: 'Dejar de recibir correos · ARM Global', robots: { index: false }, referrer: 'no-referrer' };
export default function Page() { return <BajaMailing />; }
