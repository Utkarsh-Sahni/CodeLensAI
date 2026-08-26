import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';

// Endpoints land here on Day 3; the module exists so AppModule wiring is stable.
@Module({
  imports: [AuthModule],
})
export class UsersModule {}
