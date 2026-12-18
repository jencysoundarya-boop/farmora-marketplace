import { Controller, Get } from '@nestjs/common';
import type { ApiResponse, HealthStatus } from '@farmora/types';
import { AppService } from './app.service.js';
import { Public } from './auth/decorators/public.decorator.js';

@Public()
@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  @Get()
  getInfo() {
    return this.appService.getServiceInfo();
  }

  @Get('health')
  async getHealth(): Promise<ApiResponse<HealthStatus>> {
    return this.appService.getHealth();
  }

  @Get('docs')
  getApiDocs() {
    return this.appService.getApiDocumentation();
  }
}
