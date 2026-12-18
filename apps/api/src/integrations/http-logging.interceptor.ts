import {
  Injectable,
  Logger,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { catchError, tap, throwError, type Observable } from 'rxjs';
import { MonitoringService } from './monitoring.service.js';

@Injectable()
export class HttpLoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger('HTTP');

  constructor(private readonly monitoring: MonitoringService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') {
      return next.handle();
    }

    const req = context.switchToHttp().getRequest<Request>();
    const res = context.switchToHttp().getResponse<Response>();
    const startedAt = Date.now();
    const safePath = (req.originalUrl ?? req.url).split('?')[0];

    return next.handle().pipe(
      tap(() => {
        const durationMs = Date.now() - startedAt;
        this.monitoring.recordRequest(durationMs, res.statusCode);
        if (process.env.NODE_ENV !== 'test') {
          this.logger.log(
            JSON.stringify({
              method: req.method,
              path: safePath,
              status: res.statusCode,
              durationMs,
            }),
          );
        }
      }),
      catchError((err: unknown) => {
        const durationMs = Date.now() - startedAt;
        const statusCode =
          typeof err === 'object' &&
          err !== null &&
          'getStatus' in err &&
          typeof (err as { getStatus: () => number }).getStatus === 'function'
            ? (err as { getStatus: () => number }).getStatus()
            : 500;
        const message =
          err instanceof Error ? err.message : 'Unhandled API error';

        if (statusCode >= 500) {
          this.monitoring.recordError({
            method: req.method,
            path: safePath,
            statusCode,
            message,
            durationMs,
            timestamp: new Date().toISOString(),
          });
        } else {
          this.monitoring.recordRequest(durationMs, statusCode);
        }
        return throwError(() => err);
      }),
    );
  }
}
