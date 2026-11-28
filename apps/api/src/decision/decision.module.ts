import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DecisionService } from './decision.service';
import { PROVIDER_TIMEOUT_MS, ProviderGateway } from './provider-gateway';

/** Default provider timeout (ADR-005 R6). Overridden by SIMULATOR_TIMEOUT_MS, e.g. in tests. */
export const DEFAULT_PROVIDER_TIMEOUT_MS = 3000;

/**
 * The automated decision: provider gateway and engine. The port tokens come
 * from the global SimulatorsModule, so nothing here imports a simulator.
 */
@Module({
  providers: [
    ProviderGateway,
    DecisionService,
    {
      provide: PROVIDER_TIMEOUT_MS,
      inject: [ConfigService],
      useFactory: (config: ConfigService): number => {
        const raw = config.get<string>('SIMULATOR_TIMEOUT_MS');
        const ms = raw === undefined || raw === '' ? DEFAULT_PROVIDER_TIMEOUT_MS : Number(raw);
        if (!Number.isSafeInteger(ms) || ms <= 0) throw new Error('SIMULATOR_TIMEOUT_MS must be a positive whole number of milliseconds.');
        return ms;
      },
    },
  ],
  exports: [DecisionService],
})
export class DecisionModule {}
