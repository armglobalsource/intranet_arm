import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { PassportModule } from '@nestjs/passport';
import { JwtModule } from '@nestjs/jwt';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import * as Joi from 'joi';
import { DatabaseModule } from './common/database/database.module';
import { StorageModule } from './common/storage/storage.module';
import { AuthController } from './auth/auth.controller';
import { UsersController } from './users/users.controller';
import { BirthdayGreetingsController } from './users/birthday-greetings.controller';
import { BirthdayGreetingsService } from './users/birthday-greetings.service';
import { RolesController } from './roles/roles.controller';
import { NotificationsController } from './notifications/notifications.controller';
import { PostgresAuthService } from './auth/postgres-auth.service';
import { PasswordRecoveryService } from './auth/password-recovery.service';
import { ResendMailerService } from './auth/resend-mailer.service';
import { PostgresUsersService } from './users/postgres-users.service';
import { PostgresRolesService } from './roles/postgres-roles.service';
import { PostgresNotificationsService } from './notifications/postgres-notifications.service';
import { PostgresJwtStrategy } from './auth/strategies/postgres-jwt.strategy';
import { JwtAuthGuard } from './auth/guards/jwt-auth.guard';
import { PendingAccountGuard } from './common/guards/pending-account.guard';
import { PostgresUsersPermissionsGuard } from './auth/guards/postgres-users-permissions.guard';
import { postgresDomainControllers,postgresDomainProviders } from './postgres-domain.providers';
import { UploadsController } from './common/storage/uploads.controller';
import { InstitutionalMailController } from './institutional-mail/mail.controller';
import { InstitutionalMailService } from './institutional-mail/mail.service';
import { WorkspaceService } from './institutional-mail/workspace.service';
import { WorkspaceProvisioningService } from './institutional-mail/workspace-provisioning.service';

// Application root: identity, permissions and every domain on PostgreSQL (Supabase).
@Module({
  imports:[
    ConfigModule.forRoot({isGlobal:true,envFilePath:['.env.supabase','.env'],validationSchema:Joi.object({
      DATABASE_URL:Joi.string().uri({scheme:['postgres','postgresql']}).required(),
      JWT_SECRET:Joi.string().min(32).required(),
      JWT_ACCESS_TTL:Joi.number().integer().min(1).default(900),
      JWT_REFRESH_TTL:Joi.number().integer().min(1).default(28800),
    }).unknown(true)}),
    DatabaseModule,StorageModule,PassportModule,
    ThrottlerModule.forRoot([{ttl:60000,limit:100}]),
    JwtModule.registerAsync({inject:[ConfigService],useFactory:(config:ConfigService)=>({secret:config.get<string>('JWT_SECRET')})}),
  ],
  controllers:[InstitutionalMailController,AuthController,UsersController,BirthdayGreetingsController,RolesController,NotificationsController,UploadsController,...postgresDomainControllers],
  providers:[
    InstitutionalMailService,WorkspaceService,WorkspaceProvisioningService,
    ...postgresDomainProviders,
    PostgresAuthService,PasswordRecoveryService,ResendMailerService,PostgresUsersService,BirthdayGreetingsService,PostgresRolesService,PostgresNotificationsService,
    PostgresJwtStrategy,
    {provide:APP_GUARD,useClass:JwtAuthGuard},
    {provide:APP_GUARD,useClass:PendingAccountGuard},
    {provide:APP_GUARD,useClass:PostgresUsersPermissionsGuard},
    {provide:APP_GUARD,useClass:ThrottlerGuard},
  ],
})
export class PostgresIdentityModule {}
