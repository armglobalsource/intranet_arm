'use client';
// Página pública del enlace «No quiero recibir más correos». Pide un clic: los antivirus de correo
// abren los enlaces solos y darían de baja a la gente sin querer.
import { useState } from 'react';
import Image from 'next/image';
import { api, apiErrorMessage } from '@/lib/api';
import m from './mailing.module.css';

export function BajaMailing() {
  const [estado, setEstado] = useState<'inicio' | 'enviando' | 'lista'>('inicio');
  const [error, setError] = useState('');
  async function confirmar() {
    setEstado('enviando'); setError('');
    const q = new URLSearchParams(window.location.search);
    try { await api.post('/mailing-baja', null, { params: { d: q.get('d') ?? '', t: q.get('t') ?? '' } }); setEstado('lista'); }
    catch (e) { setError(apiErrorMessage(e, 'No pudimos registrar tu solicitud. Inténtalo de nuevo.')); setEstado('inicio'); }
  }
  return (
    <main className={m.publica}>
      <section className={m.tarjetaPublica}>
        <Image src="/logo.png" alt="ARM Global" width={130} height={44} className="object-contain brightness-0" priority />
        {estado === 'lista' ? (
          <div role="status"><h1>Listo, no te enviaremos más mailings</h1><p>Los correos sobre tu cuenta, tus entradas o tus pagos te seguirán llegando.</p></div>
        ) : (
          <><h1>¿Dejar de recibir estos correos?</h1><p>Ya no te enviaremos invitaciones ni novedades de ARM Global. Los correos sobre tu cuenta, tus entradas o tus pagos te seguirán llegando.</p>
            {error && <p className={m.error} role="alert">{error}</p>}
            <button type="button" className={m.primary} disabled={estado === 'enviando'} onClick={() => void confirmar()}>{estado === 'enviando' ? 'Guardando…' : 'Sí, dejar de recibirlos'}</button></>
        )}
      </section>
    </main>
  );
}
