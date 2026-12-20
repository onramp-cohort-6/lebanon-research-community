import { Controller, Get } from '@nestjs/common';
import { AppService } from './app.service';
import { Public, SkipRateLimit } from './auth/decorators';

@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  // Docker Compose's health check polls this route
  @Get()
  @SkipRateLimit()
  @Public()
  getHello(): string {
    return this.appService.getHello();
  }
}
