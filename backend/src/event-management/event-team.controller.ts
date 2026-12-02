import { Body, Controller, Delete, Get, Param, ParseIntPipe, Put, Query } from '@nestjs/common';
import { IsIn } from 'class-validator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { EVENT_TEAM_LEVELS, EventTeamService, type EventTeamActor, type EventTeamLevel } from './event-team.service';

export class SetEventTeamLevelDto {
  @IsIn(Object.keys(EVENT_TEAM_LEVELS)) nivel: EventTeamLevel;
}

/** Equipo de eventos: quién ve el menú Eventos y con qué nivel. El servicio valida el ámbito de quien llama. */
@Controller('event-team')
export class EventTeamController {
  constructor(private readonly team: EventTeamService) {}

  @Get() members(@CurrentUser() u: EventTeamActor) { return this.team.members(u); }
  @Get('candidatos') candidates(@CurrentUser() u: EventTeamActor, @Query('q') q?: string) { return this.team.candidates(u, String(q ?? '').slice(0, 80)); }
  @Put(':userId') setLevel(@CurrentUser() u: EventTeamActor, @Param('userId', ParseIntPipe) userId: number, @Body() dto: SetEventTeamLevelDto) { return this.team.setLevel(u, userId, dto.nivel); }
  @Delete(':userId') remove(@CurrentUser() u: EventTeamActor, @Param('userId', ParseIntPipe) userId: number) { return this.team.remove(u, userId); }
}
