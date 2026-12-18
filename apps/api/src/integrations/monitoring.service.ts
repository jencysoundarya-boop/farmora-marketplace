import { Injectable, Logger } from '@nestjs/common';

export interface ErrorEventRecord {
  method: string;
  path: string;
  statusCode: number;
  message: string;
  durationMs: number;
  timestamp: string;
}

@Injectable()
export class MonitoringService {
  private readonly logger = new Logger('FARMORA_MONITOR');
  private totalRequests = 0;
  private errorRequests = 0;
  private totalLatencyMs = 0;
  private readonly recentErrors: ErrorEventRecord[] = [];

  recordRequest(durationMs: number, statusCode: number): void {
    this.totalRequests += 1;
    this.totalLatencyMs += durationMs;
    if (statusCode >= 500) {
      this.errorRequests += 1;
    }
  }

  recordError(entry: ErrorEventRecord): void {
    if (entry.statusCode >= 500) {
      this.errorRequests += 1;
    }
    this.recentErrors.unshift(entry);
    if (this.recentErrors.length > 40) {
      this.recentErrors.length = 40;
    }
    this.logger.error(
      JSON.stringify({
        event: 'api_error',
        method: entry.method,
        path: entry.path,
        statusCode: entry.statusCode,
        durationMs: entry.durationMs,
        message: entry.message,
      }),
    );
  }

  getMetricsSnapshot() {
    return {
      totalRequests: this.totalRequests,
      serverErrorCount: this.errorRequests,
      avgLatencyMs:
        this.totalRequests > 0
          ? Number((this.totalLatencyMs / this.totalRequests).toFixed(2))
          : 0,
      recentErrors: this.recentErrors.slice(0, 15),
    };
  }
}
