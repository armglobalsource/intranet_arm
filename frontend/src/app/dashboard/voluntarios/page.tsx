import { Suspense } from 'react';
import { Metadata } from 'next';
import { VoluntariosClient } from './VoluntariosClient';

export const metadata: Metadata = { title: 'Voluntarios · ARM' };

export default function VoluntariosPage() {
  return <Suspense><VoluntariosClient /></Suspense>;
}
