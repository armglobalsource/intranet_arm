import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ResendMailerService } from '../auth/resend-mailer.service';
import { assertCronSecret } from '../common/assert-cron';
import { DatabaseService } from '../common/database/database.service';
import { apiRows } from '../common/database/identity-sql';
import { renderBirthdayEmail } from './birthday-email';

const TIMEZONE = 'America/Santiago';
/** Resend acepta pocas llamadas por segundo. */
const PAUSE_MS = 600;

/** Días «MM-DD» que se saludan hoy en Chile. Quien nació un 29 de febrero se saluda el 1 de marzo en años no bisiestos, igual que en la vista. */
export function birthdaysToGreet(now: Date) {
  const date = new Intl.DateTimeFormat('en-CA', { timeZone: TIMEZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  const year = Number(date.slice(0, 4)), day = date.slice(5);
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  return { year, days: day === '03-01' && !leap ? ['03-01', '02-29'] : [day] };
}

@Injectable()
export class BirthdayGreetingsService {
  private readonly logger = new Logger(BirthdayGreetingsService.name);
  constructor(private db: DatabaseService, private mailer: ResendMailerService, private config: ConfigService) {}

  assertCron(authorization: string | undefined) {
    assertCronSecret(this.config.get<string>('CRON_SECRET'), authorization);
  }

  async runDaily(now = new Date()) {
    const { year, days } = birthdaysToGreet(now);
    const { origin } = this.mailer.settings();
    const people = apiRows(await this.db.query(
      `SELECT id,email,"firstName","preferredName" FROM arm_app.users
       WHERE status='active' AND nullif(btrim(email),'') IS NOT NULL AND "birthDate" ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}($|T)' AND substr("birthDate",6,5)=ANY($1::text[])
       ORDER BY id`, [days]));
    let sent = 0;
    for (const [i, person] of people.entries()) {
      if (i) await new Promise((resolve) => setTimeout(resolve, PAUSE_MS));
      const mail = renderBirthdayEmail({ firstName: person.preferredName?.trim() || person.firstName, origin });
      try {
        // La clave por persona y año evita un segundo saludo si la tarea se repite el mismo día.
        await this.mailer.sendHtml({ to: [person.email.trim()], ...mail, idempotencyKey: `birthday/${person.id}/${year}`, sender: { name: 'ARM Global' } });
        sent++;
      } catch (error) {
        // Una falla no deja sin saludo al resto. Sin correo ni nombre en el registro.
        this.logger.error(`Saludo de cumpleaños no enviado al usuario ${person.id}: ${error instanceof Error ? error.message : 'error'}`);
      }
    }
    this.logger.log(`Saludos de cumpleaños: ${sent} de ${people.length}`);
    return { birthdays: people.length, sent };
  }
}
