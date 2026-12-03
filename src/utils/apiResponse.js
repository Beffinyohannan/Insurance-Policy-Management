function sendSuccess(res, { statusCode = 200, message = 'Success', data, meta } = {}) {
  const response = {
    success: true,
    message
  };

  if (data !== undefined) {
    response.data = data;
  }

  if (meta !== undefined) {
    response.meta = meta;
  }

  return res.status(statusCode).json(response);
}

function sendError(res, { statusCode = 500, message = 'Internal server error', errors, code, data } = {}) {
  const response = {
    success: false,
    message
  };

  if (code) {
    response.code = code;
  }

  if (errors !== undefined) {
    response.errors = errors;
  }

  if (data !== undefined) {
    response.data = data;
  }

  return res.status(statusCode).json(response);
}

module.exports = {
  sendSuccess,
  sendError
};
