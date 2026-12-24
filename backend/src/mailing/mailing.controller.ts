import { BadRequestException, Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, Req, Res, UseGuards } from '@nestjs/common';
import { SkipThrottle, Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Public } from '../common/decorators/public.decorator';
import { RequirePermission } from '../common/decorators/require-permission.decorator';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { ContarDto, CrearCampanaDto, PruebaDto, Vista, VISTAS } from './mailing.dto';
import { MailingService } from './mailing.service';

@Controller('mailing')
@UseGuards(PermissionsGuard)
@RequirePermission('mailing:send')
export class MailingController {
  constructor(private readonly mailing: MailingService) {}

  @Get('campanas') campanas() { return this.mailing.campanas(); }
  @Get('rebotes') @SkipThrottle() rebotes() { return this.mailing.conexion(); }
  @Get('campanas/:id/avance') @SkipThrottle()
  avance(@Param('id', ParseUUIDPipe) id: string) { return this.mailing.avance(id); }
  @Get('campanas/:id/personas')
  // Parámetros uno a uno: la ruta de Next agrega «path» a la consulta y un DTO completo la rechazaría.
  personas(@Param('id', ParseUUIDPipe) id: string, @Query('ver') ver: string, @Query('q') q?: string, @Query('desde') desde?: string) {
    if (!VISTAS.includes(ver as Vista) || (q !== undefined && (typeof q !== 'string' || q.length > 100)) || (desde !== undefined && !/^\d{1,6}$/.test(String(desde)))) throw new BadRequestException('Consulta no válida.');
    return this.mailing.personas(id, { ver: ver as Vista, q, desde: Number(desde ?? 0) });
  }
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

/** Público: enlaces de los correos. Registra quién hizo clic y lleva al destino. */
@Controller('mailing-clic')
export class MailingClicController {
  constructor(private readonly mailing: MailingService) {}
  @Public() @SkipThrottle() @Get()
  async clic(@Query('d') d: string, @Query('u') u: string, @Query('t') t: string, @Req() req: Request, @Res() res: Response) {
    const destino = await this.mailing.clic(d, u, t, req.method === 'GET' ? req.headers['user-agent'] : undefined);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.redirect(302, destino);
  }
}

/** Público: Resend avisa aquí entregas y rebotes. La dirección lleva una firma que solo conoce quien la registró. */
@Controller('mailing-avisos')
export class MailingAvisosController {
  constructor(private readonly mailing: MailingService) {}
  @Public() @SkipThrottle() @Post() @HttpCode(200)
  aviso(@Query('t') t: string, @Body() body: any) { return this.mailing.aviso(t, body); }
}
