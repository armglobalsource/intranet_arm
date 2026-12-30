import { Controller, Get, Headers } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../common/decorators/public.decorator';
import { BirthdayGreetingsService } from './birthday-greetings.service';

@ApiExcludeController()
@Controller({ path: 'birthday-greetings', version: '1' })
export class BirthdayGreetingsController {
  constructor(private readonly service: BirthdayGreetingsService) {}

  /** Vercel Cron: saludo a quienes cumplen años hoy, una vez al día. */
  @Public() @Get('run') @Throttle({ default: { limit: 5, ttl: 60000 } })
  run(@Headers('authorization') authorization?: string) {
    this.service.assertCron(authorization);
    return this.service.runDaily();
  }
}
