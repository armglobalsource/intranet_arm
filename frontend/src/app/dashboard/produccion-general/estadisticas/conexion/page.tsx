import { Suspense } from 'react';
import { Metadata } from 'next';
import { ConexionClient } from './ConexionClient';
import './conexion.css';

export const metadata: Metadata = { title: 'Conexión · ARM' };

export default function ConexionPage() {
  return <Suspense><ConexionClient /></Suspense>;
}
