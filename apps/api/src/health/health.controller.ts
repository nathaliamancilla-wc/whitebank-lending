import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { Public } from '../common/auth/public.decorator';

export interface HealthResponse {
  status: 'ok';
  service: string;
  time: string;
}

@ApiTags('health')
@Controller('health')
export class HealthController {
  @Get()
  @Public()
  // Never rate limited, so no one can make the console's reachability check fail (A-17).
  @SkipThrottle()
  @ApiOkResponse({ description: 'The API process is up.' })
  check(): HealthResponse {
    return { status: 'ok', service: 'whitebank-lending-api', time: new Date().toISOString() };
  }
}
