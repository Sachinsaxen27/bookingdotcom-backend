const mongoose = require('mongoose');
const { ApiError } = require('./apiError');

// Your UserProfileMiddleware sets req.user (used as an id in /fetch-user-info).
// This also tolerates req.user = { id }.
module.exports = function getUserId(req) {
  const u = req.user;
  const id = u && typeof u === 'object' && u.id ? u.id : u;
  if (!id || !mongoose.isValidObjectId(String(id))) {
    throw new ApiError(401, 'UNAUTHORIZED', 'Please login to continue');
  }
  return String(id);
};
