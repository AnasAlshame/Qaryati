const errorHandler = (error, _req, res, _next) => {
  const isUniqueConstraint = error.name === 'SequelizeUniqueConstraintError';
  const isSerializationFailure = error.parent?.code === '40001';
  const statusCode =
    error.statusCode || (isUniqueConstraint || isSerializationFailure ? 409 : 500);
  const isOperational =
    Boolean(error.statusCode) || isUniqueConstraint || isSerializationFailure;

  if (!isOperational) {
    console.error(error);
  }

  const payload = {
    success: false,
    error: {
      code:
        error.code ||
        (isUniqueConstraint
          ? 'DUPLICATE_RESOURCE'
          : isSerializationFailure
            ? 'TRANSACTION_CONFLICT'
            : 'INTERNAL_SERVER_ERROR'),
      message: isUniqueConstraint
        ? 'A resource with the same unique values already exists'
        : isSerializationFailure
          ? 'The request conflicted with another transaction; please retry'
        : isOperational
          ? error.message
          : 'An unexpected error occurred',
    },
  };

  if (error.details) {
    payload.error.details = error.details;
  }

  res.status(statusCode).json(payload);
};

module.exports = { errorHandler };
