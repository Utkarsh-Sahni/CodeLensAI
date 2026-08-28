import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { CurrentUserId } from '../auth/current-user.decorator';
import { SessionGuard } from '../auth/session.guard';
import { ConnectRepositoryDto } from './dto/connect-repository.dto';
import { RepositoriesService } from './repositories.service';

@Controller('repositories')
@UseGuards(SessionGuard)
export class RepositoriesController {
  constructor(private readonly repositories: RepositoriesService) {}

  /** Repos connected to CodeLens. */
  @Get()
  list(@CurrentUserId() userId: string) {
    return this.repositories.listConnected(userId);
  }

  /** Every repo on GitHub the user could connect. */
  @Get('available')
  listAvailable(@CurrentUserId() userId: string) {
    return this.repositories.listAvailable(userId);
  }

  @Post()
  connect(@CurrentUserId() userId: string, @Body() dto: ConnectRepositoryDto) {
    return this.repositories.connect(userId, dto.fullName);
  }

  @Delete(':id')
  @HttpCode(204)
  async disconnect(
    @CurrentUserId() userId: string,
    @Param('id') id: string
  ): Promise<void> {
    await this.repositories.disconnect(userId, id);
  }
}
