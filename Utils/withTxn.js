const mongoose = require('mongoose');

// Runs fn(session) inside a MongoDB transaction when USE_MONGO_TRANSACTIONS=true
// (requires a replica set / Atlas). Otherwise runs fn(null) without a transaction.
module.exports = async function withTxn(fn) {
  if (process.env.USE_MONGO_TRANSACTIONS !== 'true') return fn(null);
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await fn(session);
    });
    return result;
  } finally {
    session.endSession();
  }
};
