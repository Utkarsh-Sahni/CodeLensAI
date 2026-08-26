import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { RequestWithUser } from './session.guard';

/** Injects the authenticated user's id. Requires SessionGuard on the route. */
export const CurrentUserId = createParamDecorator(
  (_data: unknown, context: ExecutionContext): string => {
    return context.switchToHttp().getRequest<RequestWithUser>().userId;
  }
);
