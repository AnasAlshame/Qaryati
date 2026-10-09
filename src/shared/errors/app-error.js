class AppError extends Error {
  constructor(message, statusCode = 500, code = 'INTERNAL_SERVER_ERROR', details) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    Error.captureStackTrace(this, this.constructor);
  }
}

class NotFoundError extends AppError {
  constructor(message = 'Resource not found', code = 'RESOURCE_NOT_FOUND', details) {
    super(message, 404, code, details);
  }
}

class ConflictError extends AppError {
  constructor(message = 'Resource conflict', code = 'RESOURCE_CONFLICT', details) {
    super(message, 409, code, details);
  }
}

class RequestValidationError extends AppError {
  constructor(message = 'Request validation failed', details) {
    super(message, 400, 'VALIDATION_ERROR', details);
  }
}

module.exports = {
  AppError,
  NotFoundError,
  ConflictError,
  RequestValidationError,
};
