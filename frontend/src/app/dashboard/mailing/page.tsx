import type { Metadata } from 'next';
import { MailingClient } from '@/components/mailing/MailingClient';

export const metadata: Metadata = { title: 'Mailing · ARM Global' };
export default function Page() { return <MailingClient />; }
