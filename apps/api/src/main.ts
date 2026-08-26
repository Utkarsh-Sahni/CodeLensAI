import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { ValidationPipe } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const config = app.get(ConfigService);

  app.use(cookieParser());
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));

  // credentials: true is required for the browser to send the session cookie.
  app.enableCors({
    origin: config.get<string>('webUrl'),
    credentials: true,
  });

  const port = config.get<number>('port')!;
  await app.listen(port);
  console.log(`API running on http://localhost:${port}`);
}

bootstrap();
