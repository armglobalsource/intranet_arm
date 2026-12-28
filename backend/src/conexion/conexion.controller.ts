import { Body, Controller, Get, Param, Patch, Put, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { ConexionService } from './conexion.service';
import { GuardarConexionDto, ObservarConexionDto, SubirConexionDto } from './dto/conexion.dto';

// Quién ve, ingresa o revisa depende también del campus (permiso o lista de administradores): lo decide el servicio.
@UseGuards(JwtAuthGuard)
@Controller('conexion')
export class ConexionController {
  constructor(private readonly conexion: ConexionService) {}

  @Get()
  recientes(@CurrentUser() user: any) { return this.conexion.recientes(user); }

  @Get('semana')
  semana(@CurrentUser() user: any, @Query('semana') semana?: string, @Query('campusId') campusId?: string) {
    return this.conexion.semana(user, campusId, semana);
  }

  @Get('resumen')
  resumen(@CurrentUser() user: any, @Query('desde') desde?: string, @Query('hasta') hasta?: string, @Query('campusId') campusId?: string) {
    return this.conexion.resumen(user, desde, hasta, campusId);
  }

  @Put('semana')
  guardar(@CurrentUser() user: any, @Body() dto: GuardarConexionDto) { return this.conexion.guardar(user, dto); }

  @Patch(':id/subir')
  subir(@CurrentUser() user: any, @Param('id') id: string, @Body() dto: SubirConexionDto) { return this.conexion.revisar(user, id, dto.version, null); }

  @Patch(':id/observar')
  observar(@CurrentUser() user: any, @Param('id') id: string, @Body() dto: ObservarConexionDto) { return this.conexion.revisar(user, id, dto.version, dto.observacion); }
}
