import { Test, TestingModule } from '@nestjs/testing';
import { AppController } from './app.controller';
import { SenderGeService } from './sms/sender-ge.service';
import { AppService } from './app.service';

describe('AppController', () => {
  let appController: AppController;

  beforeEach(async () => {
    const app: TestingModule = await Test.createTestingModule({
      controllers: [AppController],
      providers: [AppService, {provide:SenderGeService,useValue:{isConfigured:()=>false}}],
    }).compile();

    appController = app.get<AppController>(AppController);
  });

  describe('root', () => {
    it('should return "Hello World!"', () => {
      expect(appController.getHello()).toBe('Hello World!');
    });
  });
});
