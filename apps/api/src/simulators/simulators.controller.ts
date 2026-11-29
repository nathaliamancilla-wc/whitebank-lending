import { Body, Controller, Get, Logger, NotFoundException, Param, Put, Req, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { SimulatedFault } from '@whitebank/contracts';
import type { AuthenticatedUser } from '../common/auth/authenticated-user';
import { CurrentUser } from '../common/auth/current-user.decorator';
import { JsonOnlyGuard } from '../common/auth/json-only.guard';
import { Roles } from '../common/auth/roles.decorator';
import type { RequestWithId } from '../common/request-id.middleware';
import { SetFaultDto } from './dto/set-fault.dto';
import { SIMULATORS, SimulatorFaultsService } from './simulator-faults.service';

export interface SimulatorView {
  name: string;
  label: string;
  fault: SimulatedFault;
  simulated: true;
}

/**
 * "Simulator controls" (ADR-005 R4, A-65): only the seeded testing account
 * (`TEST_ADMIN`) may read and set each simulator's fault mode (domain §2);
 * staff roles get 403. A testing tool over synthetic data.
 */
@ApiTags('simulators')
@Controller('simulators')
export class SimulatorsController {
  private readonly logger = new Logger(SimulatorsController.name);

  constructor(private readonly faults: SimulatorFaultsService) {}

  /** The testing account only (A-65): staff roles get 403 from the global roles guard. */
  @Get()
  @Roles('TEST_ADMIN')
  list(): { items: SimulatorView[] } {
    return { items: SIMULATORS.map((s) => this.view(s.name)) };
  }

  @Put(':name')
  @Roles('TEST_ADMIN')
  @UseGuards(JsonOnlyGuard)
  set(@Param('name') name: string, @Body() body: SetFaultDto, @CurrentUser() actor: AuthenticatedUser, @Req() req: RequestWithId): SimulatorView {
    if (!this.faults.isSimulator(name)) throw new NotFoundException('Simulator not found.');
    this.faults.set(name, body.fault);
    // IDs only (non-negotiable 13).
    this.logger.log(`[${req.requestId}] simulator ${name} fault=${body.fault} user=${actor.id}`);
    return this.view(name);
  }

  private view(name: (typeof SIMULATORS)[number]['name']): SimulatorView {
    const s = SIMULATORS.find((x) => x.name === name)!;
    return { name: s.name, label: s.label, fault: this.faults.get(s.name), simulated: true };
  }
}
