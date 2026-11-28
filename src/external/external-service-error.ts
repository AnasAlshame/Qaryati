// src/external/external-service-error.ts

import { AppError } from '../errors/app-error';

// Extends AppError (like NotFoundError and ConflictError) so the shared error
// handler turns it into the standard { success: false, error: { code, message } }.
// `retryable` tells the client whether repeating the (idempotent) request can help.
export class ExternalServiceError extends AppError {
  readonly retryable: boolean;

  constructor(
    message: string,
    statusCode: number,
    code: string,
    retryable = false,
  ) {
    super(message, statusCode, code);
    this.name = 'ExternalServiceError';
    this.retryable = retryable;
  }
}

export class ExternalServiceTimeoutError extends ExternalServiceError {
  constructor(message = 'The external service did not respond in time') {
    super(message, 504, 'EXTERNAL_SERVICE_TIMEOUT', true);
  }
}

export class ExternalServiceUnavailableError extends ExternalServiceError {
  constructor(message = 'The external service is currently unavailable') {
    super(message, 502, 'EXTERNAL_SERVICE_UNAVAILABLE', true);
  }
}

export class ExternalServiceRejectedError extends ExternalServiceError {
  constructor(message = 'The external service rejected the request') {
    super(message, 502, 'EXTERNAL_SERVICE_REJECTED');
  }
}

export class ExternalServiceInvalidResponseError extends ExternalServiceError {
  constructor(message = 'The external service returned an unexpected response') {
    super(message, 502, 'EXTERNAL_SERVICE_INVALID_RESPONSE');
  }
}

export class ExternalServiceRateLimitedError extends ExternalServiceError {
  constructor(message = 'The external service rate limit was reached, try again shortly') {
    super(message, 503, 'EXTERNAL_SERVICE_RATE_LIMITED');
  }
}
