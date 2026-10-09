const sendSuccess = (res, data, options = {}) => {
  const { statusCode = 200, meta, pagination } = options;
  const payload = { success: true, data };

  if (meta !== undefined) {
    payload.meta = meta;
  }

  if (pagination !== undefined) {
    payload.pagination = pagination;
  }

  return res.status(statusCode).json(payload);
};

module.exports = { sendSuccess };
