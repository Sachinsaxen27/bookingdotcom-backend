class ApiError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

// Wraps an async controller and converts thrown errors into JSON responses.
const handle = (fn) => async (req, res) => {
  try {
    await fn(req, res);
  } catch (err) {
    if (err instanceof ApiError) {
      return res.status(err.status).json({
        success: false,
        code: err.code,
        message: err.message,
        ...(err.details ? { details: err.details } : {}),
      });
    }
    if (err && err.name === 'ValidationError') {
      return res.status(400).json({ success: false, code: 'VALIDATION_ERROR', message: err.message });
    }
    console.error('Unhandled error:', err);
    return res.status(500).json({ success: false, code: 'SERVER_ERROR', message: 'Something went wrong' });
  }
};

module.exports = { ApiError, handle };
