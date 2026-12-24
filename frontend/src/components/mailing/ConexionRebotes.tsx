'use client';
// Conexión con Resend para recibir entregas y rebotes. Se configura una vez; después solo confirma que funciona.
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Check, Copy } from 'lucide-react';
import { api } from '@/lib/api';
import m from './mailing.module.css';

const EVENTOS = ['email.delivered', 'email.delivery_delayed', 'email.bounced', 'email.complained', 'email.failed', 'email.suppressed'];

export function ConexionRebotes() {
  const [copiado, setCopiado] = useState(false);
  const { data } = useQuery({ queryKey: ['mailing-rebotes'], queryFn: async () => (await api.get<{ url: string; ultimoAviso: string | null }>('/mailing/rebotes')).data, refetchInterval: (q) => (q.state.data?.ultimoAviso ? false : 8000) });
  if (!data?.url) return null;
  if (data.ultimoAviso) return <p className={m.conectado}><Check size={16} aria-hidden="true" />Rebotes conectados con Resend.</p>;

  async function copiar() { try { await navigator.clipboard.writeText(data!.url); setCopiado(true); } catch { setCopiado(false); } }
  return (
    <section className={m.card} aria-labelledby="ml-rebotes">
      <h2 id="ml-rebotes">Conecta los rebotes (una sola vez)</h2>
      <p className={m.muted}>Hazlo antes de enviar: Resend solo avisa de lo que ocurre después de conectarlo.</p>
      <ol className={m.pasos}>
        <li>Copia esta dirección. Es privada, no la compartas.
          <div className={m.copiar}><input readOnly aria-label="Dirección para Resend" value={data.url} onFocus={(e) => e.target.select()} /><button type="button" className={m.secondary} onClick={() => void copiar()}><Copy size={15} aria-hidden="true" />{copiado ? 'Copiada' : 'Copiar'}</button></div></li>
        <li>Entra a <a href="https://resend.com/webhooks" target="_blank" rel="noopener noreferrer">resend.com/webhooks</a>, toca «Add webhook» y pégala en «Endpoint URL».</li>
        <li>Marca estos eventos y guarda: <code>{EVENTOS.join(', ')}</code></li>
        <li>Envíate una prueba. Cuando llegue el primer aviso, este recuadro dirá «Rebotes conectados».</li>
      </ol>
    </section>
  );
}
