import {
  BadRequestException, Body, Controller, Delete, Get, Param, ParseIntPipe, Post, Put, Query, UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Throttle } from '@nestjs/throttler';
import { ResendMailerService } from '../auth/resend-mailer.service';
import { SendWeeklyReportDto, WeeklyReportRecipientsDto } from './dto/weekly-report.dto';
import { WeeklyReportSettings } from './weekly-report.settings';
import { renderWeeklyReportHtml, renderWeeklyReportText, weekLabel } from './weekly-report.html';
import { validDay } from './statistics-range';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { RequirePermission } from '../common/decorators/require-permission.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { hasPermission } from '../common/permissions';
import { PostgresEstadisticasService } from './postgres-estadisticas.service';
import { GroupBy } from './postgres-estadisticas.service';
import { RecordType } from './postgres-estadisticas.service';
import { statisticsRange } from './statistics-range';
import { StatisticsNotesService } from './statistics-notes.service';
import { StatisticsTeamService } from './statistics-team.service';
import { CampusAccessService } from './campus-access.service';
import { AddTeamMemberDto, SaveCampusAccessDto, SaveStatisticsNoteDto } from './dto/statistics-admin.dto';

@UseGuards(JwtAuthGuard, PermissionsGuard)
@RequirePermission('estadisticas:view')
@Controller('estadisticas')
export class EstadisticasController {
  constructor(
    private readonly estadisticas: PostgresEstadisticasService,
    private readonly mailer: ResendMailerService,
    private readonly config: ConfigService,
    private readonly settings: WeeklyReportSettings,
    private readonly notes: StatisticsNotesService,
    private readonly team: StatisticsTeamService,
    private readonly campusAccess: CampusAccessService,
  ) {}

  // ── Notas de contexto (semanas con volumen inusual) ─────────────────────

  @Get('notas')
  listNotes(@Query('desde') desde: string, @Query('hasta') hasta: string, @CurrentUser() user: any) {
    if (!validDay(desde ?? '') || !validDay(hasta ?? '') || desde > hasta) throw new BadRequestException('Rango inválido');
    const all = hasPermission(user.permissions ?? [], 'estadisticas:viewAll');
    return this.notes.list(desde, hasta, all ? null : [Number(user.campusId)].filter((id) => Number.isSafeInteger(id) && id > 0));
  }

  @Put('notas')
  @RequirePermission('estadisticas:manage')
  saveNote(@Body() dto: SaveStatisticsNoteDto, @CurrentUser() user: any) {
    return this.notes.save(dto, Number(user.sub));
  }

  @Delete('notas/:id')
  @RequirePermission('estadisticas:manage')
  removeNote(@Param('id') id: string) {
    return this.notes.remove(id);
  }

  // ── Equipo de Estadísticas (administradores del módulo) ─────────────────

  @Get('equipo')
  @RequirePermission('estadisticas:manage')
  teamMembers() {
    return this.team.members();
  }

  @Get('equipo/candidatos')
  @RequirePermission('roles:manage')
  teamCandidates(@Query('q') q?: string) {
    return this.team.candidates(String(q ?? '').slice(0, 80));
  }

  // Funciones por campus: quién registra, aprueba o consulta los reportes de cada campus.
  @Get('equipo/campus')
  @RequirePermission('estadisticas:manage')
  campusTeam() {
    return this.campusAccess.list();
  }

  @Put('equipo/campus/:userId')
  @RequirePermission('roles:manage')
  saveCampusAccess(@Param('userId', ParseIntPipe) userId: number, @Body() dto: SaveCampusAccessDto, @CurrentUser() user: any) {
    return this.campusAccess.save(Number(user.sub), userId, dto.campusId, dto.funciones);
  }

  @Delete('equipo/campus/:userId')
  @RequirePermission('roles:manage')
  removeCampusAccess(@Param('userId', ParseIntPipe) userId: number) {
    return this.campusAccess.remove(userId);
  }

  @Post('equipo')
  @RequirePermission('roles:manage')
  addTeamMember(@Body() dto: AddTeamMemberDto) {
    return this.team.add(dto.userId);
  }

  @Delete('equipo/:userId')
  @RequirePermission('roles:manage')
  removeTeamMember(@Param('userId', ParseIntPipe) userId: number) {
    return this.team.remove(userId);
  }

  private reportUrl(semana: string) {
    const origin = (this.config.get<string>('FRONTEND_URL') ?? '').replace(/\/+$/, '');
    return /^https:\/\//.test(origin) ? `${origin}/dashboard/produccion-general/estadisticas/reporte-semanal?semana=${semana}` : undefined;
  }

  /** Reporte semanal de todos los campus (lo que antes se armaba a mano). */
  @Get('reporte-semanal')
  @RequirePermission('estadisticas:viewAll')
  async weeklyReport(@Query('semana') semana: string, @Query('porRevisar') porRevisar?: string) {
    if (!validDay(semana ?? '')) throw new BadRequestException('Semana inválida');
    const report = await this.estadisticas.weeklyReport(semana, porRevisar === '1' || porRevisar === 'true');
    return { ...report, html: renderWeeklyReportHtml(report, { avisos: false }) };
  }

  /** Lista de destinatarios compartida (la usa quien envíe el reporte, desde cualquier equipo). */
  @Get('reporte-semanal/destinatarios')
  @RequirePermission('estadisticas:viewAll')
  recipients() {
    return this.settings.recipients();
  }

  @Put('reporte-semanal/destinatarios')
  @RequirePermission('estadisticas:viewAll')
  saveRecipients(@Body() dto: WeeklyReportRecipientsDto, @CurrentUser() user: any) {
    return this.settings.saveRecipients(dto.destinatarios, String(user?.email ?? user?.sub ?? ''));
  }

  @Post('reporte-semanal/enviar')
  @RequirePermission('estadisticas:viewAll')
  @Throttle({ default: { ttl: 60000, limit: 5 } })
  async sendWeeklyReport(@Body() dto: SendWeeklyReportDto, @CurrentUser() user: any) {
    if (!validDay(dto.semana)) throw new BadRequestException('Semana inválida');
    const report = await this.estadisticas.weeklyReport(dto.semana, !!dto.porRevisar);
    const to = [...new Set(dto.destinatarios.map((d) => d.trim().toLowerCase()))];
    const sent = await this.mailer.sendHtml({
      to,
      subject: `Reporte semanal ARM · Sem. ${weekLabel(report.semana)}`,
      html: renderWeeklyReportHtml(report, { appUrl: this.reportUrl(report.semana.desde) }),
      text: renderWeeklyReportText(report),
      // Evita un doble envío por doble clic; un reenvío un minuto después sí sale.
      idempotencyKey: `weekly-report/${user?.sub ?? 'user'}/${report.semana.desde}/${Math.floor(Date.now() / 60000)}`,
    });
    // La lista usada queda guardada para el próximo envío (si la tabla de configuración ya existe).
    const guardada = await this.settings.saveRecipients(to, String(user?.email ?? user?.sub ?? '')).then(() => true, () => false);
    return { enviado: true, id: sent.id, destinatarios: to.length, semana: report.semana, listaGuardada: guardada };
  }

  @Get()
  async dashboard(
    @Query('year') yearText: string,
    @Query('groupBy') groupByText: string | undefined,
    @Query('campusId') campusIdText: string | undefined,
    @Query('type') typeText: string | undefined,
    @CurrentUser() user: any,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('country') country?: string,
    @Query('period') period?: string,
  ) {
    const year = Number(yearText);
    if (!Number.isInteger(year) || year < 2000 || year > 2100) {
      throw new BadRequestException('year inválido');
    }

    const groupBy: GroupBy = groupByText === 'year' ? 'year' : groupByText === 'week' ? 'week' : 'month';
    if (groupByText && !['week', 'month', 'year'].includes(groupByText)) {
      throw new BadRequestException('groupBy inválido');
    }

    const type: RecordType = ['encuentro', 'evento'].includes(typeText ?? '')
      ? typeText as RecordType
      : 'all';
    if (typeText && !['all', 'encuentro', 'evento'].includes(typeText)) {
      throw new BadRequestException('type inválido');
    }

    const canViewAll = hasPermission(user.permissions ?? [], 'estadisticas:viewAll');
    const requestedCampusId = campusIdText ? Number(campusIdText) : undefined;
    if (campusIdText !== undefined && (!/^\d+$/.test(campusIdText) || !Number.isSafeInteger(requestedCampusId) || requestedCampusId! <= 0)) {
      throw new BadRequestException('campusId inválido');
    }

    if (!canViewAll && (!Number.isSafeInteger(Number(user.campusId)) || Number(user.campusId) <= 0)) {
      throw new BadRequestException('Tu cuenta no tiene un campus asignado');
    }
    if (!canViewAll && requestedCampusId && requestedCampusId !== Number(user.campusId)) {
      throw new BadRequestException('No puedes consultar otro campus');
    }

    if (period !== undefined && period !== 'history') throw new BadRequestException('Período inválido');
    const history = period === 'history';
    statisticsRange(year, from, to, history);
    if (country && country.length > 100) throw new BadRequestException('País inválido');
    return this.estadisticas.dashboard({
      year,
      groupBy,
      type,
      campusId: canViewAll ? requestedCampusId : Number(user.campusId),
      canViewAll,
      from, to, country, history,
    });
  }
}
