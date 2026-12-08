import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
} from '@nestjs/swagger';

import { Public } from '../auth/decorators/public.decorator';
import { HealthResponseDto } from './dto/health-response.dto';
import { HealthService } from './health.service';

@ApiTags('health')
@Public()
@Controller('health')
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get()
  @ApiOperation({
    summary: 'Liveness and database readiness probe',
    description:
      'Returns 200 when the application and the PostgreSQL connection are healthy, 503 otherwise. ' +
      'Registered outside the global API prefix.',
  })
  @ApiOkResponse({ type: HealthResponseDto, description: 'Application and database are healthy' })
  @ApiServiceUnavailableResponse({
    type: HealthResponseDto,
    description: 'Database is unreachable',
  })
  async check(): Promise<HealthResponseDto> {
    const result = await this.healthService.check();

    if (result.status !== 'ok') {
      throw new ServiceUnavailableException(result);
    }

    return result;
  }
}
