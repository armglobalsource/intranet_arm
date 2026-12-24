import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { SkipThrottle, Throttle } from '@nestjs/throttler';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Public } from '../common/decorators/public.decorator';
import { RequirePermission } from '../common/decorators/require-permission.decorator';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { ContarDto, CrearCampanaDto, PruebaDto } from './mailing.dto';
import { MailingService } from './mailing.service';

@Controller('mailing')
@UseGuards(PermissionsGuard)
@RequirePermission('mailing:send')
export class MailingController {
  constructor(private readonly mailing: MailingService) {}

  @Get('campanas') campanas() { return this.mailing.campanas(); }
  @Post('audiencia') @HttpCode(200) audiencia(@Body() dto: ContarDto) { return this.mailing.contar(dto.audiencia); }
  @Post('prueba') @HttpCode(200) @Throttle({ default: { limit: 10, ttl: 60000 } })
  prueba(@Body() dto: PruebaDto) { return this.mailing.prueba(dto); }
  @Post('campanas') @Throttle({ default: { limit: 5, ttl: 60000 } })
  crear(@CurrentUser() u: { sub: number }, @Body() dto: CrearCampanaDto) { return this.mailing.crear(u.sub, dto); }
  // La pantalla pide una tanda tras otra hasta terminar.
  @Post('campanas/:id/tanda') @HttpCode(200) @SkipThrottle()
  tanda(@Param('id', ParseUUIDPipe) id: string) { return this.mailing.tanda(id); }
  @Post('campanas/:id/detener') @HttpCode(200)
  detener(@Param('id', ParseUUIDPipe) id: string) { return this.mailing.cambiarEstado(id, 'enviando', 'detenida'); }
  @Post('campanas/:id/retomar') @HttpCode(200)
  retomar(@Param('id', ParseUUIDPipe) id: string) { return this.mailing.cambiarEstado(id, 'detenida', 'enviando'); }
}

/** Público: lo usan la página de baja y el botón «Cancelar suscripción» de Gmail y Outlook (un clic, sin sesión). */
@Controller('mailing-baja')
export class MailingBajaController {
  constructor(private readonly mailing: MailingService) {}
  @Public() @SkipThrottle() @Post() @HttpCode(200)
  baja(@Query('d') d: string, @Query('t') t: string) { return this.mailing.baja(d, t); }
}
