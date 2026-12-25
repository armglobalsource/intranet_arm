import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'crypto';
import { CampaignMail, ResendMailerService } from '../auth/resend-mailer.service';
import { DatabaseService } from '../common/database/database.service';
import { CrearCampanaDto, Personas, PruebaDto } from './mailing.dto';
import { armarCorreo, Audiencia, audienciaSql, avisoAutorizado, bajaValida, claveGrupo, clicValido, datoPendiente, Destinatario, errorHtml, esRobot, leerAviso, POR_TANDA, SIN_PAIS, urlAvisos } from './mailing.rules';

const SIN_BAJA = `NOT EXISTS (SELECT 1 FROM arm_app.mailing_bajas b WHERE b.email = m.email)`;
/** Direcciones que rebotaron, que Resend bloqueó o que marcaron spam en cualquier mailing: no se les vuelve a escribir. */
const SIN_REBOTE = `m.email NOT IN (SELECT r.email FROM arm_app.mailing_destinatarios r JOIN arm_app.mailing_entregas e ON e.resend_id = r.resend_id WHERE e.estado IN ('rebotado','bloqueado','spam'))`;
const RECIBE = `${SIN_BAJA} AND ${SIN_REBOTE}`;
/** Si un lote reservado no se confirmó en este tiempo, el envío se cortó y se puede reintentar. */
const LOTE_VENCIDO = `interval '2 minutes'`;
/** Más rechazos que esto en una tanda apuntan a un problema del correo, no de las direcciones. */
const MAX_RECHAZOS = 10;

type Campana = { id: string; asunto: string; remitente: string; html: string; estado: string };
type Corte = { motivo: 'espera' | 'cuota' };

@Injectable()
export class MailingService {
  private readonly logger = new Logger(MailingService.name);
  constructor(private readonly db: DatabaseService, private readonly mailer: ResendMailerService, private readonly config: ConfigService) {}

  /** Si falta la migración, avisa con claridad en vez de un error 500. */
  private async conTablas<T>(fn: () => Promise<T>): Promise<T> {
    try { return await fn(); } catch (error) {
      if ((error as { code?: string })?.code === '42P01') throw new ServiceUnavailableException('Falta aplicar la migración del mailing en la base de datos.');
      throw error;
    }
  }

  private enlace() {
    const origin = (this.config.get<string>('FRONTEND_URL') ?? '').split(',')[0].trim().replace(/\/+$/, '');
    const secreto = this.config.get<string>('JWT_SECRET') ?? '';
    if (!/^https?:\/\/[^/]+$/.test(origin) || !secreto) throw new ServiceUnavailableException('El mailing no está configurado. Avisa al administrador del sistema.');
    return { origin, secreto };
  }

  private validarAudiencia(a: Audiencia) {
    if (!a.wix.length && !a.gp.length) throw new BadRequestException('Elige al menos un grupo de contactos.');
    if (!a.paises.length) throw new BadRequestException('Elige al menos un país.');
  }

  /** Cuántos correos distintos recibirían el mailing, y cuántos hay por país con esos grupos. */
  contar(a: Audiencia) {
    return this.conTablas(async () => {
      const f = audienciaSql(a), g = audienciaSql(a, false);
      const [total, paises, base] = await Promise.all([
        this.db.query(`SELECT count(DISTINCT m.email) FILTER (WHERE ${RECIBE})::int AS total,
            count(DISTINCT m.email) FILTER (WHERE m.fuente = 'wix' AND ${RECIBE})::int AS wix,
            count(DISTINCT m.email) FILTER (WHERE m.fuente = 'gp' AND ${RECIBE})::int AS gp,
            count(DISTINCT m.email) FILTER (WHERE NOT ${SIN_BAJA})::int AS bajas,
            count(DISTINCT m.email) FILTER (WHERE ${SIN_BAJA} AND NOT (${SIN_REBOTE}))::int AS rebotes
          FROM arm_app.mailing_contactos m WHERE ${f.where}`, f.values),
        this.db.query(`SELECT coalesce(m.pais, '${SIN_PAIS}') AS pais, count(DISTINCT m.email)::int AS total
          FROM arm_app.mailing_contactos m WHERE ${g.where} AND ${RECIBE} GROUP BY 1 ORDER BY 2 DESC, 1`, g.values),
        this.db.query(`SELECT EXISTS (SELECT 1 FROM arm_app.mailing_contactos) AS cargados`),
      ]);
      return { ...total.rows[0], paises: paises.rows, cargados: base.rows[0].cargados as boolean };
    });
  }

  campanas() {
    return this.conTablas(async () => (await this.db.query(
      `SELECT c.id, c.asunto, c.remitente, c.audiencia, c.total, c.estado, c.created_at AS "createdAt", c.terminada_at AS "terminadaAt",
              (SELECT count(DISTINCT k.destinatario_id)::int FROM arm_app.mailing_clics k JOIN arm_app.mailing_destinatarios x ON x.id = k.destinatario_id WHERE x.campana_id = c.id) AS clics,
              coalesce(nullif(trim(concat_ws(' ', u."firstName", u."lastName")), ''), u.email) AS "creadoPor", r.*
         FROM (SELECT * FROM arm_app.mailing_campanas ORDER BY created_at DESC LIMIT 50) c
         LEFT JOIN arm_app.users u ON u.id = c.creado_por
         CROSS JOIN LATERAL (SELECT count(*) FILTER (WHERE d.estado = 'enviado')::int AS enviados, count(*) FILTER (WHERE d.estado = 'fallido')::int AS fallidos,
              count(*) FILTER (WHERE d.estado = 'omitido')::int AS omitidos, count(*) FILTER (WHERE e.estado = 'entregado')::int AS entregados,
              count(*) FILTER (WHERE e.estado = 'rebotado')::int AS rebotados
            FROM arm_app.mailing_destinatarios d LEFT JOIN arm_app.mailing_entregas e ON e.resend_id = d.resend_id WHERE d.campana_id = c.id) r
        ORDER BY c.created_at DESC`)).rows);
  }

  /** El mismo correo, solo a la dirección indicada. */
  async prueba(dto: PruebaDto) {
    const { asunto, remitente } = this.revisar(dto);
    const { origin, secreto } = this.enlace();
    const correo = armarCorreo(dto.html, { id: 0, email: dto.para.trim().toLowerCase(), nombre: null }, origin, secreto);
    const r = await this.mailer.sendCampaignBatch([{ ...correo, subject: `[PRUEBA] ${asunto}` }], { senderName: remitente, idempotencyKey: `mailing-prueba/${randomUUID()}` });
    if (r.status === 'quota') throw new ServiceUnavailableException('Se alcanzó el límite de envíos del plan de correo (Resend).');
    if (r.status !== 'sent') throw new ServiceUnavailableException('No se pudo enviar la prueba. Inténtalo de nuevo.');
    return { message: `Prueba enviada a ${correo.to}. Revisa tu bandeja y también el spam.` };
  }

  private revisar(dto: { asunto: string; remitente: string; html: string }) {
    const asunto = dto.asunto.replace(/\s+/g, ' ').trim(), remitente = dto.remitente.replace(/[<>"\s]+/g, ' ').trim();
    if (!asunto) throw new BadRequestException('Escribe el asunto.');
    if (!remitente) throw new BadRequestException('Escribe el nombre del remitente.');
    const error = errorHtml(dto.html);
    if (error) throw new BadRequestException(error);
    return { asunto, remitente };
  }

  /** Guarda el correo y la lista de destinatarios. Todavía no envía: eso lo hace `tanda`. */
  crear(userId: number, dto: CrearCampanaDto) {
    const { asunto, remitente } = this.revisar(dto);
    const falta = datoPendiente(dto.html) ?? datoPendiente(dto.asunto);
    if (falta) throw new BadRequestException(`Falta completar ${falta} en el correo.`);
    this.validarAudiencia(dto.audiencia);
    this.enlace();
    return this.conTablas(() => this.db.transaction(async (client) => {
      const { rows: [c] } = await client.query(
        `INSERT INTO arm_app.mailing_campanas (asunto, remitente, html, audiencia, total, creado_por) VALUES ($1,$2,$3,$4::jsonb,$5,$6) RETURNING id`,
        [asunto, remitente, dto.html, JSON.stringify(dto.audiencia), dto.totalEsperado, userId]);
      const f = audienciaSql(dto.audiencia);
      // Un correo por persona; si está en Wix y en Grupos Pequeños se usa el nombre que tenga letras.
      const { rowCount } = await client.query(
        `INSERT INTO arm_app.mailing_destinatarios (campana_id, email, nombre)
         SELECT $4::uuid, x.email, x.nombre FROM (
           SELECT DISTINCT ON (m.email) m.email, CASE WHEN m.nombre ~ '[[:alpha:]]' THEN m.nombre END AS nombre
             FROM arm_app.mailing_contactos m WHERE ${f.where} AND ${RECIBE}
            ORDER BY m.email, (m.nombre ~ '[[:alpha:]]') DESC NULLS LAST, m.fuente) x
         ORDER BY x.email`, [...f.values, c.id]);
      if (rowCount !== dto.totalEsperado) throw new ConflictException(`La audiencia cambió: ahora son ${rowCount} correos. Revísala y confirma de nuevo.`);
      return { id: c.id as string, total: rowCount };
    }));
  }

  async cambiarEstado(id: string, desde: string, hacia: string) {
    const { rowCount } = await this.conTablas(() => this.db.query(`UPDATE arm_app.mailing_campanas SET estado = $3 WHERE id = $1 AND estado = $2`, [id, desde, hacia]));
    if (!rowCount) throw new ConflictException('El envío ya cambió de estado. Actualiza la página.');
    return { estado: hacia };
  }

  /** Envía hasta 100 correos y devuelve el avance. */
  async tanda(id: string) {
    const c = (await this.conTablas(() => this.db.query<Campana>(`SELECT id, asunto, remitente, html, estado FROM arm_app.mailing_campanas WHERE id = $1`, [id]))).rows[0];
    if (!c) throw new NotFoundException('Envío no encontrado.');
    let corte: Corte | null = null;
    if (c.estado === 'enviando') {
      const lote = await this.reservar(id);
      if (lote.length) corte = await this.enviar(c, lote, { rechazos: 0 });
    }
    const { rows: [n] } = await this.db.query(
      `SELECT count(*) FILTER (WHERE estado = 'enviado')::int AS enviados, count(*) FILTER (WHERE estado = 'fallido')::int AS fallidos,
              count(*) FILTER (WHERE estado = 'omitido')::int AS omitidos, count(*) FILTER (WHERE estado = 'pendiente')::int AS pendientes,
              count(*) FILTER (WHERE estado = 'enviando')::int AS en_curso, count(*)::int AS total
         FROM arm_app.mailing_destinatarios WHERE campana_id = $1`, [id]);
    let estado = c.estado;
    if (estado === 'enviando' && n.pendientes === 0 && n.en_curso === 0) {
      await this.db.query(`UPDATE arm_app.mailing_campanas SET estado = 'enviada', terminada_at = now() WHERE id = $1 AND estado = 'enviando'`, [id]);
      estado = 'enviada';
      this.logger.log(`Mailing ${id} terminado: ${n.enviados} enviados, ${n.fallidos} con error`);
    }
    // Sin pendientes pero con un lote sin confirmar: hay que esperar para reintentarlo.
    if (!corte && estado === 'enviando' && n.pendientes === 0) corte = { motivo: 'espera' };
    return { estado, enviados: n.enviados, fallidos: n.fallidos, omitidos: n.omitidos, total: n.total, pausa: corte?.motivo ?? null };
  }

  /** Aparta el siguiente grupo. Primero retoma un lote cortado, con las mismas personas (misma clave en Resend). */
  private reservar(campanaId: string): Promise<Destinatario[]> {
    return this.db.transaction(async (client) => {
      const { rows: [c] } = await client.query(`SELECT estado FROM arm_app.mailing_campanas WHERE id = $1 FOR UPDATE`, [campanaId]);
      if (c?.estado !== 'enviando') return [];
      const vencido = (await client.query(
        `SELECT lote FROM arm_app.mailing_destinatarios WHERE campana_id = $1 AND estado = 'enviando' AND reservado_at < now() - ${LOTE_VENCIDO} ORDER BY id LIMIT 1`, [campanaId])).rows[0];
      let rows: Destinatario[];
      if (vencido) {
        rows = (await client.query(
          `UPDATE arm_app.mailing_destinatarios SET reservado_at = now() WHERE campana_id = $1 AND lote = $2 AND estado = 'enviando' RETURNING id, email, nombre`, [campanaId, vencido.lote])).rows;
      } else {
        // Quien se dio de baja después de crear el envío ya no lo recibe.
        await client.query(
          `UPDATE arm_app.mailing_destinatarios d SET estado = 'omitido' FROM arm_app.mailing_bajas b WHERE d.campana_id = $1 AND d.estado = 'pendiente' AND b.email = d.email`, [campanaId]);
        rows = (await client.query(
          `UPDATE arm_app.mailing_destinatarios SET estado = 'enviando', lote = $2, reservado_at = now()
            WHERE id IN (SELECT id FROM arm_app.mailing_destinatarios WHERE campana_id = $1 AND estado = 'pendiente' ORDER BY id LIMIT ${POR_TANDA})
           RETURNING id, email, nombre`, [campanaId, randomUUID()])).rows;
      }
      return rows.sort((a, b) => Number(a.id) - Number(b.id));
    });
  }

  /**
   * Envía un grupo. Resend rechaza el grupo completo si una dirección es inválida, así que ante un
   * rechazo se divide por la mitad hasta aislarla: solo esa queda con error.
   */
  private async enviar(c: Campana, grupo: Destinatario[], cuenta: { rechazos: number }): Promise<Corte | null> {
    const ids = grupo.map((d) => d.id);
    const { origin, secreto } = this.enlace();
    const correos: CampaignMail[] = grupo.map((d) => ({ ...armarCorreo(c.html, d, origin, secreto), subject: c.asunto }));
    const r = await this.mailer.sendCampaignBatch(correos, { senderName: c.remitente, idempotencyKey: claveGrupo(c.id, ids) });
    switch (r.status) {
      case 'sent':
        await this.db.query(
          `UPDATE arm_app.mailing_destinatarios d SET estado = 'enviado', enviado_at = now(), resend_id = x.resend_id, error = NULL
             FROM unnest($1::bigint[], $2::text[]) AS x(id, resend_id) WHERE d.id = x.id`, [ids, ids.map((_, i) => r.ids[i] ?? null)]);
        return null;
      case 'unknown': // No se sabe si salió: queda reservado y se reintenta luego con la misma clave, sin duplicar.
        return { motivo: 'espera' };
      case 'rate_limit':
        await this.liberar(ids);
        return { motivo: 'espera' };
      case 'quota':
        await this.liberar(ids);
        return { motivo: 'cuota' };
      case 'rejected':
        if (grupo.length === 1) {
          await this.db.query(`UPDATE arm_app.mailing_destinatarios SET estado = 'fallido', error = 'Dirección rechazada por el proveedor' WHERE id = $1`, [ids[0]]);
          cuenta.rechazos++;
          return null;
        } else {
          if (cuenta.rechazos >= MAX_RECHAZOS) {
            await this.liberar(ids);
            await this.db.query(`UPDATE arm_app.mailing_campanas SET estado = 'detenida' WHERE id = $1 AND estado = 'enviando'`, [c.id]);
            throw new ServiceUnavailableException('El proveedor está rechazando el correo. Se detuvo el envío: revisa el HTML y el asunto.');
          }
          const mitad = Math.ceil(grupo.length / 2);
          const primera = await this.enviar(c, grupo.slice(0, mitad), cuenta);
          if (primera) { await this.liberar(ids.slice(mitad)); return primera; }
          return this.enviar(c, grupo.slice(mitad), cuenta);
        }
      default: // Clave, dominio o permisos de Resend: no es culpa de los destinatarios.
        await this.liberar(ids);
        throw new ServiceUnavailableException('El proveedor de correo rechazó el envío. Avisa al administrador del sistema.');
    }
  }

  private liberar(ids: (number | string)[]) {
    return this.db.query(`UPDATE arm_app.mailing_destinatarios SET estado = 'pendiente', lote = NULL, reservado_at = NULL WHERE id = ANY($1::bigint[]) AND estado = 'enviando'`, [ids]);
  }

  /** Avance de un envío: estado de los correos y clics por enlace. */
  avance(id: string) {
    return this.conTablas(async () => {
      const [envio, enlaces] = await Promise.all([
        this.db.query(`SELECT c.id, c.asunto, c.estado, c.total, r.*,
              (SELECT count(DISTINCT k.destinatario_id)::int FROM arm_app.mailing_clics k JOIN arm_app.mailing_destinatarios d ON d.id = k.destinatario_id WHERE d.campana_id = c.id) AS clics
            FROM arm_app.mailing_campanas c
            CROSS JOIN LATERAL (SELECT count(*) FILTER (WHERE d.estado = 'enviado')::int AS enviados, count(*) FILTER (WHERE d.estado = 'fallido')::int AS fallidos,
                count(*) FILTER (WHERE d.estado = 'omitido')::int AS omitidos, count(*) FILTER (WHERE d.estado IN ('pendiente','enviando'))::int AS pendientes,
                count(*) FILTER (WHERE e.estado = 'entregado')::int AS entregados, count(*) FILTER (WHERE e.estado = 'rebotado')::int AS rebotados,
                count(*) FILTER (WHERE e.estado = 'bloqueado')::int AS bloqueados, count(*) FILTER (WHERE e.estado = 'spam')::int AS spam,
                max(d.enviado_at) AS "ultimoEnvio"
              FROM arm_app.mailing_destinatarios d LEFT JOIN arm_app.mailing_entregas e ON e.resend_id = d.resend_id WHERE d.campana_id = c.id) r
           WHERE c.id = $1`, [id]),
        this.db.query(`SELECT k.url, count(*)::int AS personas, sum(k.veces)::int AS veces
            FROM arm_app.mailing_clics k JOIN arm_app.mailing_destinatarios d ON d.id = k.destinatario_id
           WHERE d.campana_id = $1 GROUP BY k.url ORDER BY 2 DESC, 1 LIMIT 30`, [id]),
      ]);
      if (!envio.rows[0]) throw new NotFoundException('Envío no encontrado.');
      return { ...envio.rows[0], enlaces: enlaces.rows };
    });
  }

  /** Personas de un envío, de a 50. */
  personas(id: string, dto: Personas) {
    const FILTROS: Record<Personas['ver'], string> = {
      clic: 'k.veces IS NOT NULL', 'sin-clic': `d.estado = 'enviado' AND k.veces IS NULL`, enviado: `d.estado = 'enviado'`,
      entregado: `e.estado = 'entregado'`, rebotado: `e.estado IN ('rebotado','bloqueado','spam')`,
      fallido: `d.estado = 'fallido'`, pendiente: `d.estado IN ('pendiente','enviando')`, omitido: `d.estado = 'omitido'`,
    };
    const q = (dto.q ?? '').trim().replace(/[\\%_]/g, '\\$&');
    return this.conTablas(async () => {
      const { rows } = await this.db.query(
        `SELECT d.id, d.email, d.nombre, d.estado, d.enviado_at AS "enviadoAt", coalesce(e.motivo, d.error) AS error, e.estado AS entrega, k.veces, k.ultimo AS "ultimoClic", coalesce(k.enlaces, '{}') AS enlaces
           FROM arm_app.mailing_destinatarios d
           LEFT JOIN (SELECT x.destinatario_id, sum(x.veces)::int AS veces, max(x.ultimo_at) AS ultimo, array_agg(x.url ORDER BY x.ultimo_at DESC) AS enlaces
                        FROM arm_app.mailing_clics x JOIN arm_app.mailing_destinatarios y ON y.id = x.destinatario_id WHERE y.campana_id = $1 GROUP BY 1) k ON k.destinatario_id = d.id
           LEFT JOIN arm_app.mailing_entregas e ON e.resend_id = d.resend_id
          WHERE d.campana_id = $1 AND ${FILTROS[dto.ver]} AND ($2 = '' OR d.email ILIKE '%' || $2 || '%' OR d.nombre ILIKE '%' || $2 || '%')
          ORDER BY k.ultimo DESC NULLS LAST, d.id LIMIT 51 OFFSET $3`, [id, q, dto.desde]);
      return { personas: rows.slice(0, 50), hayMas: rows.length > 50 };
    });
  }

  /** Dirección para registrar en Resend y cuándo llegó el último aviso. */
  conexion() {
    const { origin, secreto } = this.enlace();
    return this.conTablas(async () => ({
      url: urlAvisos(origin, secreto),
      ultimoAviso: (await this.db.query(`SELECT ultimo_aviso_at AS f FROM arm_app.mailing_conexion`)).rows[0]?.f ?? null,
    }));
  }

  /** Aviso de Resend. Solo se guardan los de correos del mailing; llegan desordenados y manda el más grave. */
  async aviso(token: unknown, body: unknown) {
    if (!avisoAutorizado(this.enlace().secreto, token)) throw new ForbiddenException();
    await this.db.query(`INSERT INTO arm_app.mailing_conexion AS c (id) VALUES (true) ON CONFLICT (id) DO UPDATE SET ultimo_aviso_at = now() WHERE c.ultimo_aviso_at < now() - interval '1 minute'`);
    const e = leerAviso(body);
    if (!e) return { ok: true };
    const orden = (campo: string) => `array_position(ARRAY['demorado','entregado','bloqueado','rebotado','spam'], ${campo})`;
    await this.db.query(
      `INSERT INTO arm_app.mailing_entregas AS g (resend_id, estado, motivo)
       SELECT $1, $2, $3 WHERE EXISTS (SELECT 1 FROM arm_app.mailing_destinatarios WHERE resend_id = $1)
                            OR EXISTS (SELECT 1 FROM arm_app.mailing_destinatarios WHERE email = $4 AND estado = 'enviando')
       ON CONFLICT (resend_id) DO UPDATE SET estado = excluded.estado, motivo = excluded.motivo, actualizado_at = now()
        WHERE ${orden('excluded.estado')} > ${orden('g.estado')}`, [e.resendId, e.estado, e.motivo, e.para]);
    return { ok: true };
  }

  /** Destino de un enlace del correo. Si el registro falla o demora, la persona igual llega. */
  async clic(id: unknown, url: unknown, token: unknown, agente?: string): Promise<string> {
    if (!clicValido(this.enlace().secreto, id, url, token)) throw new BadRequestException('El enlace no es válido o está incompleto.');
    if (id !== '0' && !esRobot(agente)) {
      let espera: NodeJS.Timeout | undefined;
      const registro = this.db.query(
        `INSERT INTO arm_app.mailing_clics AS k (destinatario_id, url) SELECT id, $2 FROM arm_app.mailing_destinatarios WHERE id = $1
         ON CONFLICT (destinatario_id, md5(url)) DO UPDATE SET veces = k.veces + 1, ultimo_at = now()`, [id, url])
        .catch((e: Error) => this.logger.warn(`No se registró un clic: ${e.message}`));
      await Promise.race([registro, new Promise((ok) => { espera = setTimeout(ok, 1500); })]);
      clearTimeout(espera);
    }
    return url as string;
  }

  async baja(id: unknown, token: unknown) {
    if (!bajaValida(this.enlace().secreto, id, token)) throw new BadRequestException('El enlace no es válido o está incompleto.');
    // Los correos de prueba usan el destinatario 0: el enlace funciona, pero no da de baja a nadie.
    await this.conTablas(() => this.db.query(
      `INSERT INTO arm_app.mailing_bajas (email, campana_id) SELECT email, campana_id FROM arm_app.mailing_destinatarios WHERE id = $1 ON CONFLICT (email) DO NOTHING`, [id]));
    return { ok: true };
  }
}
