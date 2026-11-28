import { Module } from '@nestjs/common';
import { DecisionService } from './decision.service';
import { ProviderGateway } from './provider-gateway';

/**
 * The automated decision: provider gateway and engine. The port tokens come
 * from the global SimulatorsModule and the timeout from the global
 * ProviderCallModule, so nothing here imports a simulator.
 */
@Module({
  providers: [ProviderGateway, DecisionService],
  exports: [DecisionService],
})
export class DecisionModule {}
