import type { Metadata } from 'next';
import { AgendaClient } from './AgendaClient';

export const metadata: Metadata = {
  title: 'Fichas técnicas ARM Global · Esta semana',
  description: 'Fichas técnicas publicadas de la semana en curso, por campus.',
  openGraph: {
    title: 'Fichas técnicas ARM Global · Esta semana',
    description: 'Fichas técnicas publicadas de la semana en curso, por campus.',
    type: 'website',
  },
};

export default function FichasTecnicasPage() {
  return <AgendaClient />;
}
