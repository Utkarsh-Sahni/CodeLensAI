import {
  BadRequestException,
  Controller,
  Headers,
  HttpCode,
  Logger,
  Post,
  Req,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import { WebhooksService } from './webhooks.service';

@Controller('webhooks')
export class WebhooksController {
  private readonly logger = new Logger(WebhooksController.name);

  constructor(private readonly webhooks: WebhooksService) {}

  /**
   * Public endpoint — GitHub calls this. Authenticity rests entirely on the
   * HMAC signature, so it is verified against the per-repo secret before the
   * payload is trusted for anything.
   */
  @Post('github')
  @HttpCode(202)
  async receive(
    @Req() request: Request,
    @Headers('x-github-event') event: string | undefined,
    @Headers('x-hub-signature-256') signature: string | undefined,
    @Headers('x-github-delivery') delivery: string | undefined
  ) {
    // Needs the exact bytes GitHub signed, so this relies on the raw-body
    // middleware registered in main.ts.
    const raw = (request as Request & { rawBody?: Buffer }).rawBody;
    if (!raw) {
      throw new BadRequestException('Raw request body unavailable');
    }

    if (!event) {
      throw new BadRequestException('Missing X-GitHub-Event header');
    }

    if (!signature) {
      throw new UnauthorizedException('Missing X-Hub-Signature-256 header');
    }

    // GitHub sends this once when the hook is created.
    if (event === 'ping') {
      const verified = await this.webhooks.verifyAnyRepository(raw, signature);
      if (!verified) {
        throw new UnauthorizedException('Signature verification failed');
      }
      this.logger.log(`Webhook ping accepted (delivery ${delivery})`);
      return { ok: true };
    }

    if (event === 'push') {
      return this.webhooks.handlePushEvent(raw, signature, delivery);
    }

    if (event !== 'pull_request') {
      // Acknowledge and ignore. Returning an error would make GitHub retry.
      this.logger.debug(`Ignoring unsupported event "${event}"`);
      return { ignored: event };
    }

    return this.webhooks.handlePullRequestEvent(raw, signature, delivery);
  }
}
