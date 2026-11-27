// src/external/external-service-error.ts

export class ExternalServiceError extends Error {
  readonly retryable: boolean;
  readonly statusCode: number;
  readonly code: string;

  constructor(
    message: string,
    statusCode: number,
    code: string,
    retryable = false,
  ) {
    super(message);
    this.name = 'ExternalServiceError';
    this.statusCode = statusCode;
    this.code = code;
    this.retryable = retryable;
    Object.setPrototypeOf(this, new.target.prototype);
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