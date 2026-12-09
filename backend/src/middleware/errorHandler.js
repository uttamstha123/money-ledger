function notFoundHandler(req, res) {
  res.status(404).json({
    success: false,
    code: 'ROUTE_NOT_FOUND',
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  });
}

function errorHandler(err, req, res, next) {
  if (err.code === 11000) {
    const fields = Object.keys(err.keyPattern || {});
    const code = fields.includes('email')
      ? 'AUTH_EMAIL_EXISTS'
      : fields.includes('normalizedName')
      ? 'PERSON_DUPLICATE'
      : 'DUPLICATE_ENTRY';
    const message = fields.includes('email')
      ? 'An account with this email already exists.'
      : fields.includes('normalizedName')
      ? 'A person with this name already exists.'
      : 'Duplicate entry detected.';
    return res.status(409).json({
      success: false,
      code,
      message,
    });
  }

  if (err.name === 'ValidationError') {
    const errors = Object.values(err.errors).map((e) => e.message);
    return res.status(400).json({
      success: false,
      code: 'VALIDATION_ERROR',
      message: errors[0] || 'Validation failed',
      errors,
    });
  }

  if (err.name === 'CastError') {
    return res.status(400).json({
      success: false,
      code: 'INVALID_ID',
      message: `Invalid ${err.path}: ${err.value}`,
    });
  }

  const statusCode = err.statusCode || 500;
  const message =
    statusCode === 500 && process.env.NODE_ENV === 'production'
      ? 'Internal server error'
      : err.message || 'Internal server error';

  if (statusCode >= 500) {
    console.error('[Server Error]', err);
  }

  res.status(statusCode).json({
    success: false,
    code: err.errorCode || (statusCode >= 500 ? 'INTERNAL_ERROR' : 'REQUEST_ERROR'),
    message,
  });
}

module.exports = { notFoundHandler, errorHandler };
