import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';

export interface HealthResponse {
  status: 'ok';
  service: string;
  time: string;
}

@ApiTags('health')
@Controller('health')
export class HealthController {
  @Get()
  @ApiOkResponse({ description: 'The API process is up.' })
  check(): HealthResponse {
    return { status: 'ok', service: 'whitebank-lending-api', time: new Date().toISOString() };
  }
}
