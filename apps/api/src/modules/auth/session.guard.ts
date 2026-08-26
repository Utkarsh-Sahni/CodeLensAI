import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import { SessionService } from './session.service';

export interface RequestWithUser extends Request {
  userId: string;
}

@Injectable()
export class SessionGuard implements CanActivate {
  constructor(private readonly session: SessionService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<RequestWithUser>();
    const token = request.cookies?.[this.session.cookieName];

    if (!token) {
      throw new UnauthorizedException('Not authenticated');
    }

    const payload = await this.session.verify(token);
    if (!payload) {
      throw new UnauthorizedException('Invalid or expired session');
    }

    request.userId = payload.sub;
    return true;
  }
}
