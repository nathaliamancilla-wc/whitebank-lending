import { ApiProperty } from '@nestjs/swagger';
import type { SimulatedFault } from '@whitebank/contracts';
import { IsIn } from 'class-validator';
import { FAULTS } from '../simulator-faults.service';

export class SetFaultDto {
  @ApiProperty({ enum: FAULTS })
  @IsIn(FAULTS as unknown as string[], { message: 'Choose one of: none, outage, timeout, malformed.' })
  fault: SimulatedFault;
}
