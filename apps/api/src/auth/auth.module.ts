import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { UsersModule } from '../users/users.module';
import { AUTH_CONFIG, buildAuthConfig } from './auth.config';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { SessionService } from './session.service';

@Module({
  imports: [UsersModule],
  controllers: [AuthController],
  providers: [
    {
      provide: AUTH_CONFIG,
      inject: [ConfigService],
      // Runs at app initialisation, so the API (and every e2e app) refuses to start without a valid secret.
      useFactory: (config: ConfigService) =>
        buildAuthConfig({
          SESSION_SECRET: config.get<string>('SESSION_SECRET'),
          COOKIE_SECURE: config.get<string>('COOKIE_SECURE'),
        }),
    },
    SessionService,
    AuthService,
  ],
  exports: [AUTH_CONFIG, SessionService],
})
export class AuthModule {}
