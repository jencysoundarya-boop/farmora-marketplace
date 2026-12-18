import { Test, TestingModule } from '@nestjs/testing';
import { FARMORA_BRAND } from '@farmora/shared';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { PrismaService } from './prisma/prisma.service.js';

describe('AppController', () => {
  let appController: AppController;

  beforeEach(async () => {
    const app: TestingModule = await Test.createTestingModule({
      controllers: [AppController],
      providers: [
        AppService,
        {
          provide: PrismaService,
          useValue: {
            isHealthy: async () => true,
          },
        },
      ],
    }).compile();

    appController = app.get<AppController>(AppController);
  });

  describe('service info and health', () => {
    it('should return FARMORA service info', () => {
      const info = appController.getInfo();
      expect(info.brand).toBe(FARMORA_BRAND.name);
      expect(info.tagline).toBe(FARMORA_BRAND.tagline);
    });

    it('should return healthy status payload when database is connected', async () => {
      const health = await appController.getHealth();
      expect(health.success).toBe(true);
      expect(health.data.service).toBe('farmora-api');
      expect(health.data.status).toBe('ok');
      expect(health.data.database).toBe('connected');
    });
  });
});
