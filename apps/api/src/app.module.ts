import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ApplicantsModule } from './applicants/applicants.module';
import { AuditModule } from './audit/audit.module';
import { AuthModule } from './auth/auth.module';
import { BookingModule } from './booking/booking.module';
import { CasesModule } from './cases/cases.module';
import { ProviderCallModule } from './common/bounded-call';
import { SessionService } from './auth/session.service';
import { RolesGuard } from './common/auth/roles.guard';
import { SessionGuard } from './common/auth/session.guard';
import { globalThrottleTracker } from './common/auth/throttle-trackers';
import { dataSourceOptions } from './database/data-source';
import { databaseUrl } from './database/database-url';
import { HealthController } from './health/health.controller';
import { OffersModule } from './offers/offers.module';
import { QueuesModule } from './queues/queues.module';
import { ReferralsModule } from './referrals/referrals.module';
import { SimulatorsModule } from './simulators/simulators.module';
import { UsersModule } from './users/users.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: ['.env', '../../.env'] }),
    ProviderCallModule,
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        dataSourceOptions(
          databaseUrl({
            NODE_ENV: config.get<string>('NODE_ENV'),
            DATABASE_URL: config.get<string>('DATABASE_URL'),
            DATABASE_URL_TEST: config.get<string>('DATABASE_URL_TEST'),
          }),
        ),
    }),
    UsersModule,
    AuthModule,
    QueuesModule,
    SimulatorsModule,
    OffersModule,
    BookingModule,
    ReferralsModule,
    ApplicantsModule,
    AuditModule,
    CasesModule,
    // General limit: 100 requests per minute per signed-in user per route (A-17).
    // Health and sign-out skip it; sign-in has its own per-username limit (A-14).
    ThrottlerModule.forRootAsync({
      imports: [AuthModule],
      inject: [SessionService],
      useFactory: (sessions: SessionService) => ({
        throttlers: [{ ttl: 60_000, limit: 100 }],
        getTracker: globalThrottleTracker(sessions),
        errorMessage: 'Too many requests. Wait a minute and try again.',
      }),
    }),
  ],
  controllers: [HealthController],
  providers: [
    // Global guards run in this order (design D5): rate limit, then session, then role.
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: SessionGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
})
export class AppModule {}
