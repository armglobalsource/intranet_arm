import { Body, Controller, Delete, Get, Param, ParseIntPipe, ParseUUIDPipe, Patch, Post, Put, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import {
  ActualizarEquipoDto, CrearEquipoDto, DisponibilidadVoluntarioDto, GuardarConvocatoriaDto, MiembroDto, PedirDisponibilidadDto, ResponderConvocatoriaDto, ResponsableDto,
} from './dto/voluntarios.dto';
import { VoluntariosService } from './voluntarios.service';

// El acceso depende del campus y del equipo (administrador, pastor, líder o voluntario): lo decide el servicio.
@UseGuards(JwtAuthGuard)
@Controller('voluntarios')
export class VoluntariosController {
  constructor(private readonly svc: VoluntariosService) {}

  @Get('inicio')
  inicio(@CurrentUser() user: any) { return this.svc.inicio(user); }

  // Mi servicio
  @Get('mio')
  mio(@CurrentUser() user: any) { return this.svc.mio(user); }
  @Put('mio/disponibilidad')
  disponibilidad(@CurrentUser() user: any, @Body() dto: DisponibilidadVoluntarioDto) { return this.svc.guardarDisponibilidad(user, dto); }
  @Patch('mio/convocatorias')
  responder(@CurrentUser() user: any, @Body() dto: ResponderConvocatoriaDto) { return this.svc.responder(user, dto); }

  // Campus
  @Get('buscar')
  buscar(@CurrentUser() user: any, @Query('q') q?: string) { return this.svc.buscar(user, q ?? ''); }
  @Get('campus/:id')
  campus(@CurrentUser() user: any, @Param('id', ParseIntPipe) id: number) { return this.svc.campus(user, id); }
  @Get('campus/:id/personas')
  personas(@CurrentUser() user: any, @Param('id', ParseIntPipe) id: number, @Query('sinCampus') sinCampus?: string) { return this.svc.personas(user, id, sinCampus === 'true'); }
  @Get('campus/:id/semana')
  semanaCampus(@CurrentUser() user: any, @Param('id', ParseIntPipe) id: number, @Query('semana') semana?: string) { return this.svc.semanaCampus(user, id, semana); }
  @Put('campus/:id/responsables')
  responsable(@CurrentUser() user: any, @Param('id', ParseIntPipe) id: number, @Body() dto: ResponsableDto) { return this.svc.responsable(user, id, dto); }

  // Equipos
  @Post('equipos')
  crear(@CurrentUser() user: any, @Body() dto: CrearEquipoDto) { return this.svc.crearEquipo(user, dto); }
  @Patch('equipos/:id')
  actualizar(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ActualizarEquipoDto) { return this.svc.actualizarEquipo(user, id, dto); }
  @Put('equipos/:id/personas/:personaId')
  asignar(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string, @Param('personaId', ParseIntPipe) personaId: number, @Body() dto: MiembroDto) { return this.svc.asignar(user, id, personaId, dto.rol); }
  @Delete('equipos/:id/personas/:personaId')
  quitar(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string, @Param('personaId', ParseIntPipe) personaId: number) { return this.svc.quitar(user, id, personaId); }

  // Convocatoria semanal
  @Get('equipos/:id/semana')
  semanaEquipo(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string, @Query('semana') semana?: string) { return this.svc.semanaEquipo(user, id, semana); }
  @Post('equipos/:id/semana/disponibilidad')
  pedir(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string, @Body() dto: PedirDisponibilidadDto) { return this.svc.pedirDisponibilidad(user, id, dto.semana); }
  @Put('equipos/:id/semana')
  guardar(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string, @Body() dto: GuardarConvocatoriaDto) { return this.svc.guardar(user, id, dto); }
}
