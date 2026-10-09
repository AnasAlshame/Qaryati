const { NotFoundError } = require('../shared/errors/app-error');

const notFound = (req, _res, next) => {
  next(
    new NotFoundError(
      `Route not found: ${req.method} ${req.originalUrl}`,
      'ROUTE_NOT_FOUND',
    ),
  );
};

module.exports = { notFound };
