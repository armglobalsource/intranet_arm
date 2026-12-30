import { ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { timingSafeEqual } from 'crypto';

/** Las tareas diarias solo corren con el secreto de Vercel Cron (CRON_SECRET). */
export function assertCronSecret(secret: string | undefined, authorization: string | undefined) {
  if ((secret ?? '').length < 16) throw new ServiceUnavailableException('La tarea diaria no está configurada.');
  const expected = Buffer.from(`Bearer ${secret}`), given = Buffer.from(authorization ?? '');
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) throw new UnauthorizedException();
}
