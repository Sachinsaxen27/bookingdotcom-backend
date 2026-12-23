// // const mongoose = require('mongoose');
// // const Booking = require('../Schema/BookingSchema');
// // const Payment = require('../Schema/PaymentSchema');
// // const flow = require('../Services/bookingFlowService');
// // const getUserId = require('../Utils/authUser');
// // const { ApiError, handle } = require('../Utils/apiError');

// // const publicBooking = (b) => {
// //   const o = b.toObject ? b.toObject() : b;
// //   delete o.__v;
// //   return o;
// // };
// // const addJourneyDetails = async (booking, body) => {
// //   const bus = await mongoose.model('busschema').findById(body.busId).lean();

// //   const update = {
// //     organizationId: bus?.admin_ID,
// //     'journey.pickupPoint': String(body.pickupPoint || '').trim(),
// //     'journey.dropPoint': String(body.dropPoint || '').trim(),
// //   };

// //   // departure time comes from the bus record
// //   const match = /^(\d{1,2}):(\d{2})/.exec(String(bus?.busdeparturetime || bus?.departuretime || '').trim());
// //   if (match) update['journey.departureTime'] = `${match[1].padStart(2, '0')}:${match[2]}`;

// //   // arrival time and date are calculated on the frontend
// //   if (body.arrivalTime) update['journey.arrivalTime'] = String(body.arrivalTime).slice(0, 20);
// //   if (/^\d{4}-\d{2}-\d{2}$/.test(body.arrivalDate)) update['journey.arrivalDate'] = new Date(body.arrivalDate);

// //   return Booking.findByIdAndUpdate(booking._id, { $set: update }, {  returnDocument: 'after', runValidators: true });
// //   // return Booking.findByIdAndUpdate(booking._id, { $set: update }, { new: true, runValidators: true });
// // }
// // // 5. POST /bookings  -> validate, lock atomically, create PENDING booking + Razorpay order
// // exports.createBooking = handle(async (req, res) => {
// //   const userId = getUserId(req);
// //   // console.log(req.body)
// //   const { booking, lockedUntil, order } = await flow.createBookingAndOrder(userId, req.body);
// //   const saved = await addJourneyDetails(booking, req.body);
// //   res.status(201).json({
// //     success: true,
// //     message: 'Seats locked and payment order created',
// //     booking: {
// //       bookingId: booking.bookingId,
// //       bookingObjectId: booking._id,
// //       bookingStatus: booking.bookingStatus,
// //       paymentStatus: booking.paymentStatus,
// //       // journey: booking.journey,
// //       journey: saved.journey,
// //       passengers: booking.passengers,
// //       pricing: booking.pricing,
// //       lockExpiresAt: lockedUntil,
// //     },
// //     order,
// //   });
// // });


// // // GET /admin/bookings?status=&page=&limit=
// // exports.listAdminBookings = handle(async (req, res) => {
// //   const page = Math.max(Number(req.query.page) || 1, 1);
// //   const limit = Math.min(Math.max(Number(req.query.limit) || 20, 1), 100);
// //   const filter = {
// //     organizationId: req.user, // the logged-in admin, from the token
// //     bookingStatus: req.query.status
// //       ? String(req.query.status).toUpperCase()
// //       : { $in: ['CONFIRMED', 'CANCELLED', 'COMPLETED'] }, // hide unpaid attempts
// //   };
// //   const [items, total] = await Promise.all([
// //     Booking.find(filter).sort({ bookingDate: -1 }).skip((page - 1) * limit).limit(limit)
// //       .populate('busId', 'busNumber operator').select('-__v').lean(),
// //     Booking.countDocuments(filter),
// //   ]);
// //   res.json({ success: true, page, limit, total, bookings: items });
// // });


// // // POST /bookings/:bookingId/order  -> order for seats previously held by POST /seats/lock
// // exports.createOrder = handle(async (req, res) => {
// //   const userId = getUserId(req);
// //   const booking = await flow.findOwnedBooking(userId, req.params.bookingId);
// //   const order = await flow.createOrderForBooking(booking);
// //   res.status(201).json({ success: true, bookingId: booking.bookingId, lockExpiresAt: booking.lockExpiresAt, order });
// // });

// // // 6. POST /payments/verify  (called by frontend after Razorpay Checkout success)
// // exports.verifyPayment = handle(async (req, res) => {
// //   const userId = getUserId(req);
// //   const r = await flow.verifyPayment(userId, req.body);
// //   res.status(200).json({
// //     success: true,
// //     message: r.alreadyConfirmed ? 'Payment already verified' : 'Payment successful. Booking confirmed!',
// //     bookingId: r.booking.bookingId,
// //     bookingStatus: r.booking.bookingStatus,
// //     paymentStatus: r.booking.paymentStatus,
// //     seats: r.booking.passengers.map((p) => p.seatNumber),
// //   });
// // });

// // // 7. POST /payments/failure  { bookingId | razorpay_order_id, reason? }
// // //    Used when Razorpay Checkout reports failure or the user closes the checkout.
// // //    The server checks the real payment status with Razorpay before releasing anything.
// // exports.paymentFailed = handle(async (req, res) => {
// //   const userId = getUserId(req);
// //   const { bookingId, razorpay_order_id: orderId, reason } = req.body || {};
// //   let booking;
// //   if (bookingId) booking = await flow.findOwnedBooking(userId, bookingId);
// //   else if (orderId) {
// //     const p = await Payment.findOne({ razorpayOrderId: String(orderId), userId });
// //     if (!p) throw new ApiError(404, 'PAYMENT_NOT_FOUND', 'Payment record not found');
// //     booking = await Booking.findById(p.bookingId);
// //   } else throw new ApiError(400, 'VALIDATION_ERROR', 'bookingId or razorpay_order_id is required');
// //   if (!booking) throw new ApiError(404, 'BOOKING_NOT_FOUND', 'Booking not found');

// //   const r = await flow.failBooking(booking._id, reason === 'USER_CANCELLED' ? 'USER_CANCELLED' : 'PAYMENT_FAILED',
// //     typeof reason === 'string' ? reason.slice(0, 200) : undefined);

// //   if (r.status === 'CONFIRMED') {
// //     return res.json({ success: true, message: 'Payment had actually succeeded; booking is confirmed', bookingStatus: r.booking.bookingStatus });
// //   }
// //   if (r.status === 'NOOP') {
// //     return res.json({ success: true, message: 'No seats were released (booking is already finalised)', bookingStatus: r.booking.bookingStatus });
// //   }
// //   res.json({ success: true, message: 'Seats released', bookingStatus: r.booking.bookingStatus });
// // });

// // // 8. POST /admin/release-expired-locks  (admin)
// // exports.releaseExpired = handle(async (req, res) => {
// //   const summary = await flow.releaseExpiredLocks();
// //   res.json({ success: true, summary });
// // });

// // // 9. GET /bookings/:bookingId   (Mongo _id or BK... code)
// // exports.getBooking = handle(async (req, res) => {
// //   const userId = getUserId(req);
// //   const booking = await flow.findOwnedBooking(userId, req.params.bookingId);
// //   const payment = booking.paymentId
// //     ? await Payment.findById(booking.paymentId).select('amount currency paymentStatus paymentMethod transactionId paidAt refundAmount refundedAt').lean()
// //     : null;
// //   res.json({ success: true, booking: publicBooking(booking), payment });
// // });

// // // 10. GET /bookings?status=&page=&limit=
// // exports.listMyBookings = handle(async (req, res) => {
// //   const userId = getUserId(req);
// //   const page = Math.max(Number(req.query.page) || 1, 1);
// //   const limit = Math.min(Math.max(Number(req.query.limit) || 20, 1), 50);
// //   const filter = { userId: new mongoose.Types.ObjectId(userId) };
// //   if (req.query.status) filter.bookingStatus = String(req.query.status).toUpperCase();
// //   const [items, total] = await Promise.all([
// //     Booking.find(filter).sort({ bookingDate: -1 }).skip((page - 1) * limit).limit(limit).select('-__v').lean(),
// //     Booking.countDocuments(filter),
// //   ]);
// //   res.json({ success: true, page, limit, total, bookings: items });
// // });

// // // 11. POST /bookings/:bookingId/cancel  { reason? }
// // exports.cancelBooking = handle(async (req, res) => {
// //   const userId = getUserId(req);
// //   const r = await flow.cancelBooking(userId, req.params.bookingId, (req.body || {}).reason);
// //   res.json({
// //     success: true,
// //     message: r.refundAmount > 0 ? 'Booking cancelled. Refund initiated.' : 'Booking cancelled. No refund applicable.',
// //     bookingId: r.booking.bookingId,
// //     refundPercent: r.refundPercent,
// //     refundAmount: r.refundAmount,
// //     bookingStatus: r.booking.bookingStatus,
// //   });
// // });
// // exports.cancelBooking = handle(async (req, res) => {
// //   const userId = getUserId(req);
// //   const r = await flow.cancelBooking(userId, req.params.bookingId, (req.body || {}).reason);

// //   const cancellationId = r.booking.cancellationId || `CN${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
// //   await Booking.updateOne(
// //     { _id: r.booking._id, cancellationId: null }, // never overwrite an existing ID
// //     { $set: { cancellationId, cancellationDate: new Date(), refundAmount: r.refundAmount } },
// //   );

// //   res.json({
// //     success: true,
// //     message: r.refundAmount > 0 ? 'Booking cancelled. Refund initiated.' : 'Booking cancelled. No refund applicable.',
// //     bookingId: r.booking.bookingId,
// //     cancellationId,
// //     refundPercent: r.refundPercent,
// //     refundAmount: r.refundAmount,
// //     bookingStatus: r.booking.bookingStatus,
// //   });
// // });
// const crypto = require('crypto');
// const mongoose = require('mongoose');
// const Booking = require('../Schema/BookingSchema');
// const Payment = require('../Schema/PaymentSchema');
// const flow = require('../Services/bookingFlowService');
// const getUserId = require('../Utils/authUser');
// const { ApiError, handle } = require('../Utils/apiError');

// // Check this against what AdminProfileMiddleware puts on req.
// function getAdminId(req) {
//   const id = req.admin?._id || req.admin?.id || req.user;
//   if (!id) throw new ApiError(401, 'UNAUTHORIZED', 'Admin not identified');
//   return id;
// }

// // req.isAdminBooking is set only by the admin routes
// const actorId = (req) => (req.isAdminBooking ? getAdminId(req) : getUserId(req));

// const publicBooking = (b) => {
//   const o = b.toObject ? b.toObject() : b;
//   delete o.__v;
//   return o;
// };

// const addJourneyDetails = async (booking, body) => {
//   const bus = await mongoose.model('busschema').findById(body.busId).lean();

//   const update = {
//     organizationId: bus?.admin_ID,
//     'journey.pickupPoint': String(body.pickupPoint || '').trim(),
//     'journey.dropPoint': String(body.dropPoint || '').trim(),
//   };

//   // departure time comes from the bus record
//   const match = /^(\d{1,2}):(\d{2})/.exec(String(bus?.busdeparturetime || bus?.departuretime || '').trim());
//   if (match) update['journey.departureTime'] = `${match[1].padStart(2, '0')}:${match[2]}`;

//   // arrival time and date are calculated on the frontend
//   if (body.arrivalTime) update['journey.arrivalTime'] = String(body.arrivalTime).slice(0, 20);
//   if (/^\d{4}-\d{2}-\d{2}$/.test(body.arrivalDate)) update['journey.arrivalDate'] = new Date(body.arrivalDate);

//   return Booking.findByIdAndUpdate(booking._id, { $set: update }, { returnDocument: 'after', runValidators: true });
// };

// // 5. POST /bookings and POST /admin/bookings -> validate, lock atomically, create PENDING booking + Razorpay order
// exports.createBooking = handle(async (req, res) => {
//   const userId = actorId(req);

//   // an admin can only book their own bus
//   if (req.isAdminBooking) {
//     const ownsBus = mongoose.isValidObjectId(req.body.busId)
//       && await mongoose.model('busschema').exists({ _id: req.body.busId, admin_ID: userId });
//     if (!ownsBus) throw new ApiError(404, 'BUS_NOT_FOUND', 'Bus not found');
//   }

//   const { booking, lockedUntil, order } = await flow.createBookingAndOrder(userId, req.body);
//   const saved = await addJourneyDetails(booking, req.body);
//   res.status(201).json({
//     success: true,
//     message: 'Seats locked and payment order created',
//     booking: {
//       bookingId: booking.bookingId,
//       bookingObjectId: booking._id,
//       bookingStatus: booking.bookingStatus,
//       paymentStatus: booking.paymentStatus,
//       journey: saved.journey,
//       passengers: booking.passengers,
//       pricing: booking.pricing,
//       lockExpiresAt: lockedUntil,
//     },
//     order,
//   });
// });

// // GET /admin/bookings?status=&page=&limit=
// exports.listAdminBookings = handle(async (req, res) => {
//   const page = Math.max(Number(req.query.page) || 1, 1);
//   const limit = Math.min(Math.max(Number(req.query.limit) || 20, 1), 100);
//   const filter = {
//     organizationId: getAdminId(req),
//     bookingStatus: req.query.status
//       ? String(req.query.status).toUpperCase()
//       : { $in: ['CONFIRMED', 'CANCELLED', 'COMPLETED'] }, // hide unpaid attempts
//   };
//   const [items, total] = await Promise.all([
//     Booking.find(filter).sort({ bookingDate: -1 }).skip((page - 1) * limit).limit(limit)
//       .populate('busId', 'busNumber operator').select('-__v').lean(),
//     Booking.countDocuments(filter),
//   ]);
//   res.json({ success: true, page, limit, total, bookings: items });
// });

// // POST /bookings/:bookingId/order  -> order for seats previously held by POST /seats/lock
// exports.createOrder = handle(async (req, res) => {
//   const userId = getUserId(req);
//   const booking = await flow.findOwnedBooking(userId, req.params.bookingId);
//   const order = await flow.createOrderForBooking(booking);
//   res.status(201).json({ success: true, bookingId: booking.bookingId, lockExpiresAt: booking.lockExpiresAt, order });
// });

// // 6. POST /payments/verify and POST /admin/verify-payment
// exports.verifyPayment = handle(async (req, res) => {
//   const userId = actorId(req);
//   const r = await flow.verifyPayment(userId, req.body);
//   res.status(200).json({
//     success: true,
//     message: r.alreadyConfirmed ? 'Payment already verified' : 'Payment successful. Booking confirmed!',
//     bookingId: r.booking.bookingId,
//     bookingStatus: r.booking.bookingStatus,
//     paymentStatus: r.booking.paymentStatus,
//     seats: r.booking.passengers.map((p) => p.seatNumber),
//   });
// });

// // 7. POST /payments/failure and POST /admin/payment-failed  { bookingId | razorpay_order_id, reason? }
// //    The server checks the real payment status with Razorpay before releasing anything.
// exports.paymentFailed = handle(async (req, res) => {
//   const userId = actorId(req);
//   const { bookingId, razorpay_order_id: orderId, reason } = req.body || {};
//   let booking;
//   if (bookingId) booking = await flow.findOwnedBooking(userId, bookingId);
//   else if (orderId) {
//     const p = await Payment.findOne({ razorpayOrderId: String(orderId), userId });
//     if (!p) throw new ApiError(404, 'PAYMENT_NOT_FOUND', 'Payment record not found');
//     booking = await Booking.findById(p.bookingId);
//   } else throw new ApiError(400, 'VALIDATION_ERROR', 'bookingId or razorpay_order_id is required');
//   if (!booking) throw new ApiError(404, 'BOOKING_NOT_FOUND', 'Booking not found');

//   const r = await flow.failBooking(booking._id, reason === 'USER_CANCELLED' ? 'USER_CANCELLED' : 'PAYMENT_FAILED',
//     typeof reason === 'string' ? reason.slice(0, 200) : undefined);

//   if (r.status === 'CONFIRMED') {
//     return res.json({ success: true, message: 'Payment had actually succeeded; booking is confirmed', bookingStatus: r.booking.bookingStatus });
//   }
//   if (r.status === 'NOOP') {
//     return res.json({ success: true, message: 'No seats were released (booking is already finalised)', bookingStatus: r.booking.bookingStatus });
//   }
//   res.json({ success: true, message: 'Seats released', bookingStatus: r.booking.bookingStatus });
// });

// // 8. POST /admin/release-expired-locks  (admin)
// exports.releaseExpired = handle(async (req, res) => {
//   const summary = await flow.releaseExpiredLocks();
//   res.json({ success: true, summary });
// });

// // 9. GET /bookings/:bookingId   (Mongo _id or BK... code)
// exports.getBooking = handle(async (req, res) => {
//   const userId = getUserId(req);
//   const booking = await flow.findOwnedBooking(userId, req.params.bookingId);
//   const payment = booking.paymentId
//     ? await Payment.findById(booking.paymentId).select('amount currency paymentStatus paymentMethod transactionId paidAt refundAmount refundedAt').lean()
//     : null;
//   res.json({ success: true, booking: publicBooking(booking), payment });
// });

// // 10. GET /bookings?status=&page=&limit=
// exports.listMyBookings = handle(async (req, res) => {
//   const userId = getUserId(req);
//   const page = Math.max(Number(req.query.page) || 1, 1);
//   const limit = Math.min(Math.max(Number(req.query.limit) || 20, 1), 50);
//   const filter = { userId: new mongoose.Types.ObjectId(userId) };
//   if (req.query.status) filter.bookingStatus = String(req.query.status).toUpperCase();
//   const [items, total] = await Promise.all([
//     Booking.find(filter).sort({ bookingDate: -1 }).skip((page - 1) * limit).limit(limit).select('-__v').lean(),
//     Booking.countDocuments(filter),
//   ]);
//   res.json({ success: true, page, limit, total, bookings: items });
// });

// // 11. POST /bookings/:bookingId/cancel  { reason? }
// exports.cancelBooking = handle(async (req, res) => {
//   const userId = getUserId(req);
//   const r = await flow.cancelBooking(userId, req.params.bookingId, (req.body || {}).reason);

//   const cancellationId = r.booking.cancellationId || `CN${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
//   await Booking.updateOne(
//     { _id: r.booking._id, cancellationId: null }, // never overwrite an existing ID
//     { $set: { cancellationId, cancellationDate: new Date(), refundAmount: r.refundAmount } },
//   );

//   res.json({
//     success: true,
//     message: r.refundAmount > 0 ? 'Booking cancelled. Refund initiated.' : 'Booking cancelled. No refund applicable.',
//     bookingId: r.booking.bookingId,
//     cancellationId,
//     refundPercent: r.refundPercent,
//     refundAmount: r.refundAmount,
//     bookingStatus: r.booking.bookingStatus,
//   });
// });

const crypto = require('crypto');
const mongoose = require('mongoose');
const Booking = require('../Schema/BookingSchema');
const Payment = require('../Schema/PaymentSchema');
const flow = require('../Services/bookingFlowService');
const getUserId = require('../Utils/authUser');
const { ApiError, handle } = require('../Utils/apiError');

// Check this against what AdminProfileMiddleware puts on req.
function getAdminId(req) {
  const id = req.admin?._id || req.admin?.id || req.user;
  if (!id) throw new ApiError(401, 'UNAUTHORIZED', 'Admin not identified');
  return id;
}

// req.isAdminBooking is set only by the admin routes
const actorId = (req) => (req.isAdminBooking ? getAdminId(req) : getUserId(req));

const publicBooking = (b) => {
  const o = b.toObject ? b.toObject() : b;
  delete o.__v;
  return o;
};

const addJourneyDetails = async (booking, body) => {
  const bus = await mongoose.model('busschema').findById(body.busId).lean();

  const update = {
    organizationId: bus?.admin_ID,
    'journey.pickupPoint': String(body.pickupPoint || '').trim(),
    'journey.dropPoint': String(body.dropPoint || '').trim(),
  };

  // departure time comes from the bus record
  const match = /^(\d{1,2}):(\d{2})/.exec(String(bus?.busdeparturetime || bus?.departuretime || '').trim());
  if (match) update['journey.departureTime'] = `${match[1].padStart(2, '0')}:${match[2]}`;

  // arrival time and date are calculated on the frontend
  if (body.arrivalTime) update['journey.arrivalTime'] = String(body.arrivalTime).slice(0, 20);
  if (/^\d{4}-\d{2}-\d{2}$/.test(body.arrivalDate)) update['journey.arrivalDate'] = new Date(body.arrivalDate);

  return Booking.findByIdAndUpdate(booking._id, { $set: update }, { returnDocument: 'after', runValidators: true });
};

// 5. POST /bookings and POST /admin/bookings -> validate, lock atomically, create PENDING booking + Razorpay order
exports.createBooking = handle(async (req, res) => {
  const userId = actorId(req);

  // an admin can only book their own bus
  if (req.isAdminBooking) {
    const ownsBus = mongoose.isValidObjectId(req.body.busId)
      && await mongoose.model('busschema').exists({ _id: req.body.busId, admin_ID: userId });
    if (!ownsBus) throw new ApiError(404, 'BUS_NOT_FOUND', 'Bus not found');
  }

  // only admin routes can apply a discount; a customer's value is ignored
  const adminDiscount = req.isAdminBooking ? Math.max(Number(req.body.adminDiscount) || 0, 0) : 0;
  const { booking, lockedUntil, order } = await flow.createBookingAndOrder(userId, req.body, { adminDiscount });
  const saved = await addJourneyDetails(booking, req.body);
  res.status(201).json({
    success: true,
    message: 'Seats locked and payment order created',
    booking: {
      bookingId: booking.bookingId,
      bookingObjectId: booking._id,
      bookingStatus: booking.bookingStatus,
      paymentStatus: booking.paymentStatus,
      journey: saved.journey,
      passengers: booking.passengers,
      pricing: booking.pricing,
      lockExpiresAt: lockedUntil,
    },
    order,
  });
});

// GET /admin/bookings?status=&page=&limit=
exports.listAdminBookings = handle(async (req, res) => {
  const page = Math.max(Number(req.query.page) || 1, 1);
  const limit = Math.min(Math.max(Number(req.query.limit) || 20, 1), 100);
  const filter = {
    organizationId: getAdminId(req),
    bookingStatus: req.query.status
      ? String(req.query.status).toUpperCase()
      : { $in: ['CONFIRMED', 'CANCELLED', 'COMPLETED'] }, // hide unpaid attempts
  };
  const [items, total] = await Promise.all([
    Booking.find(filter).sort({ bookingDate: -1 }).skip((page - 1) * limit).limit(limit)
      .populate('busId', 'busNumber operator').select('-__v').lean(),
    Booking.countDocuments(filter),
  ]);
  res.json({ success: true, page, limit, total, bookings: items });
});

// POST /bookings/:bookingId/order  -> order for seats previously held by POST /seats/lock
exports.createOrder = handle(async (req, res) => {
  const userId = getUserId(req);
  const booking = await flow.findOwnedBooking(userId, req.params.bookingId);
  const order = await flow.createOrderForBooking(booking);
  res.status(201).json({ success: true, bookingId: booking.bookingId, lockExpiresAt: booking.lockExpiresAt, order });
});

// 6. POST /payments/verify and POST /admin/verify-payment
exports.verifyPayment = handle(async (req, res) => {
  const userId = actorId(req);
  const r = await flow.verifyPayment(userId, req.body);
  res.status(200).json({
    success: true,
    message: r.alreadyConfirmed ? 'Payment already verified' : 'Payment successful. Booking confirmed!',
    bookingId: r.booking.bookingId,
    bookingStatus: r.booking.bookingStatus,
    paymentStatus: r.booking.paymentStatus,
    seats: r.booking.passengers.map((p) => p.seatNumber),
  });
});

// 7. POST /payments/failure and POST /admin/payment-failed  { bookingId | razorpay_order_id, reason? }
//    The server checks the real payment status with Razorpay before releasing anything.
exports.paymentFailed = handle(async (req, res) => {
  const userId = actorId(req);
  const { bookingId, razorpay_order_id: orderId, reason } = req.body || {};
  let booking;
  if (bookingId) booking = await flow.findOwnedBooking(userId, bookingId);
  else if (orderId) {
    const p = await Payment.findOne({ razorpayOrderId: String(orderId), userId });
    if (!p) throw new ApiError(404, 'PAYMENT_NOT_FOUND', 'Payment record not found');
    booking = await Booking.findById(p.bookingId);
  } else throw new ApiError(400, 'VALIDATION_ERROR', 'bookingId or razorpay_order_id is required');
  if (!booking) throw new ApiError(404, 'BOOKING_NOT_FOUND', 'Booking not found');

  const r = await flow.failBooking(booking._id, reason === 'USER_CANCELLED' ? 'USER_CANCELLED' : 'PAYMENT_FAILED',
    typeof reason === 'string' ? reason.slice(0, 200) : undefined);

  if (r.status === 'CONFIRMED') {
    return res.json({ success: true, message: 'Payment had actually succeeded; booking is confirmed', bookingStatus: r.booking.bookingStatus });
  }
  if (r.status === 'NOOP') {
    return res.json({ success: true, message: 'No seats were released (booking is already finalised)', bookingStatus: r.booking.bookingStatus });
  }
  res.json({ success: true, message: 'Seats released', bookingStatus: r.booking.bookingStatus });
});

// 8. POST /admin/release-expired-locks  (admin)
exports.releaseExpired = handle(async (req, res) => {
  const summary = await flow.releaseExpiredLocks();
  res.json({ success: true, summary });
});

// 9. GET /bookings/:bookingId   (Mongo _id or BK... code)
exports.getBooking = handle(async (req, res) => {
  const userId = getUserId(req);
  const booking = await flow.findOwnedBooking(userId, req.params.bookingId);
  const payment = booking.paymentId
    ? await Payment.findById(booking.paymentId).select('amount currency paymentStatus paymentMethod transactionId paidAt refundAmount refundedAt').lean()
    : null;
  res.json({ success: true, booking: publicBooking(booking), payment });
});
exports.bookCounter = handle(async (req, res) => {
  const userId = getAdminId(req);
  const ownsBus = mongoose.isValidObjectId(req.body.busId)
    && await mongoose.model('busschema').exists({ _id: req.body.busId, admin_ID: userId });
  if (!ownsBus) throw new ApiError(404, 'BUS_NOT_FOUND', 'Bus not found');

  const adminDiscount = Math.max(Number(req.body.adminDiscount) || 0, 0);
  const booking = await flow.createCounterBooking(userId, req.body, { adminDiscount });
  const saved = await addJourneyDetails(booking, req.body);
  res.status(201).json({ success: true, booking: publicBooking(saved) });
});
// 10. GET /bookings?status=&page=&limit=
exports.listMyBookings = handle(async (req, res) => {
  const userId = getUserId(req);
  const page = Math.max(Number(req.query.page) || 1, 1);
  const limit = Math.min(Math.max(Number(req.query.limit) || 20, 1), 50);
  const filter = { userId: new mongoose.Types.ObjectId(userId) };
  if (req.query.status) filter.bookingStatus = String(req.query.status).toUpperCase();
  const [items, total] = await Promise.all([
    Booking.find(filter).sort({ bookingDate: -1 }).skip((page - 1) * limit).limit(limit).select('-__v').lean(),
    Booking.countDocuments(filter),
  ]);
  res.json({ success: true, page, limit, total, bookings: items });
});

// 11. POST /bookings/:bookingId/cancel  { reason? }
exports.cancelBooking = handle(async (req, res) => {
  const userId = getUserId(req);
  const r = await flow.cancelBooking(userId, req.params.bookingId, (req.body || {}).reason);

  const cancellationId = r.booking.cancellationId || `CN${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  await Booking.updateOne(
    { _id: r.booking._id, cancellationId: null }, // never overwrite an existing ID
    { $set: { cancellationId, cancellationDate: new Date(), refundAmount: r.refundAmount } },
  );

  res.json({
    success: true,
    message: r.refundAmount > 0 ? 'Booking cancelled. Refund initiated.' : 'Booking cancelled. No refund applicable.',
    bookingId: r.booking.bookingId,
    cancellationId,
    refundPercent: r.refundPercent,
    refundAmount: r.refundAmount,
    bookingStatus: r.booking.bookingStatus,
  });
});