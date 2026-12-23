// const mongoose = require('mongoose');
// const crypto = require('crypto');
// const Bus = require('../Schema/BusSchema');
// const Booking = require('../Schema/BookingSchema');
// const Payment = require('../Schema/PaymentSchema');
// const seats = require('./seatInventoryService');
// const { razorpay, hmacHex, safeEqualHex } = require('./razorpayService');
// const { ApiError } = require('../Utils/apiError');
// const withTxn = require('../Utils/withTxn');
// const policy = require('../Config/cancellationPolicy');
// const priceRules = require('../Config/pricing');
// const Route = require('../Schema/BusRoutesSchema')
// const User = require('../Schema/UserProfileSchema');

// const LOCK_MINUTES = Number(process.env.SEAT_LOCK_MINUTES || 10);
// const MAX_SEATS = Number(process.env.MAX_SEATS_PER_BOOKING || 6);
// const GENDERS = ['MALE', 'FEMALE', 'OTHER'];
// const METHODS = { upi: 'UPI', card: 'CARD', netbanking: 'NET_BANKING', wallet: 'WALLET' };

// const round2 = (n) => Math.round(n * 100) / 100;
// const newBookingCode = () => 'BK' + Date.now().toString(36).toUpperCase() + crypto.randomBytes(3).toString('hex').toUpperCase();

// /* ------------------------------- validation ------------------------------- */

// function validateBookingRequest(body, { requireAmount }) {
//   const errors = [];
//   const b = body || {};
//   if (!mongoose.isValidObjectId(b.busId)) errors.push('busId is invalid');
//   if (typeof b.journeyDate !== 'string') errors.push('journeyDate is required (YYYY-MM-DD)');
//   for (const f of ['source', 'destination']) {
//     if (typeof b[f] !== 'string' || !b[f].trim()) errors.push(`${f} is required`);
//   }

//   const selected = Array.isArray(b.selectedSeats) ? b.selectedSeats.map((s) => String(s).trim().toUpperCase()) : [];
//   if (!selected.length || selected.length > MAX_SEATS) errors.push(`selectedSeats must contain 1 to ${MAX_SEATS} seats`);
//   if (new Set(selected).size !== selected.length) errors.push('selectedSeats contains duplicates');

//   const rawPax = Array.isArray(b.passengers) ? b.passengers : [];
//   if (rawPax.length !== selected.length) errors.push('passengers must contain exactly one entry per selected seat');
//   const passengers = rawPax.map((p, i) => {
//     const seatNumber = String((p && p.seatNumber) || '').trim().toUpperCase();
//     const name = String((p && p.name) || '').trim();
//     const gender = String((p && p.gender) || '').trim().toUpperCase();
//     const age = Number(p && p.age);
//     if (!selected.includes(seatNumber)) errors.push(`passengers[${i}].seatNumber must be one of selectedSeats`);
//     if (name.length < 2 || name.length > 60) errors.push(`passengers[${i}].name must be 2-60 characters`);
//     if (!Number.isInteger(age) || age < 1 || age > 120) errors.push(`passengers[${i}].age must be 1-120`);
//     if (!GENDERS.includes(gender)) errors.push(`passengers[${i}].gender must be MALE, FEMALE or OTHER`);
//     return { seatNumber, name, age, gender, save: Boolean(p && p.save) };
//   });
//   if (new Set(passengers.map((p) => p.seatNumber)).size !== passengers.length) errors.push('Two passengers share the same seat');

//   let totalAmount = null;
//   if (b.totalAmount !== undefined && b.totalAmount !== null) {
//     totalAmount = Number(b.totalAmount);
//     if (!Number.isFinite(totalAmount) || totalAmount <= 0) errors.push('totalAmount must be a positive number');
//   } else if (requireAmount) {
//     errors.push('totalAmount is required');
//   }

//   const text = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
//   const PHONE = /^\+[1-9]\d{9,14}$/;

//   let ticketDelivery = null;
//   if (b.ticketDelivery) {
//     const t = b.ticketDelivery;
//     ticketDelivery = {
//       sendSms: Boolean(t.sendSms), sendWhatsapp: Boolean(t.sendWhatsapp), sendEmail: Boolean(t.sendEmail),
//       mobileno: text(t.mobileno, 20), email: text(t.email, 100).toLowerCase(),
//       isWhatsapp: t.isWhatsapp === undefined ? undefined : Boolean(t.isWhatsapp), whatsappno: text(t.whatsappno, 20),
//     };
//     const d = ticketDelivery;
//     if (!d.sendSms && !d.sendWhatsapp && !d.sendEmail) errors.push('ticketDelivery: choose at least one channel');
//     if ((d.sendSms || d.sendWhatsapp) && !PHONE.test(d.mobileno)) errors.push('ticketDelivery.mobileno must be an international number like +919876543210');
//     if (d.sendWhatsapp && d.isWhatsapp === false && !PHONE.test(d.whatsappno)) errors.push('ticketDelivery.whatsappno is invalid');
//     if (d.sendEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email)) errors.push('ticketDelivery.email is invalid');
//   }

//   let billingAddress = null;
//   if (b.billingAddress) {
//     const a = b.billingAddress;
//     billingAddress = { address: text(a.address, 200), city: text(a.city, 80), state: text(a.state, 80), pincode: text(String(a.pincode ?? ''), 6) };
//     if (billingAddress.pincode && !/^[1-9][0-9]{5}$/.test(billingAddress.pincode)) errors.push('billingAddress.pincode must be 6 digits');
//   }

//   if (errors.length) throw new ApiError(400, 'VALIDATION_ERROR', 'Invalid request', errors);
//   return {
//     busId: String(b.busId),
//     journeyDate: b.journeyDate,
//     source: b.source.trim(),
//     destination: b.destination.trim(),
//     pickupPoint: text(b.pickupPoint, 200),
//     dropPoint: text(b.dropPoint, 200),
//     selectedSeats: selected,
//     passengers,
//     totalAmount,
//     couponCode: text(b.couponCode, 30).toUpperCase() || null,
//     ticketDelivery,
//     billingAddress,
//   };
// }

// /* ------------------------- lock seats + pending booking ------------------------- */

// // async function createLockedBooking(userId, body, { requireAmount = false } = {}) {
// //   const v = validateBookingRequest(body, { requireAmount });
// //   const adminDiscount = body?.adminDiscount
// //   const bus = await Bus.findById(v.busId).lean();
// //   if (!bus) throw new ApiError(404, 'BUS_NOT_FOUND', 'Bus not found');
// //   if (!bus.admin_ID) throw new ApiError(400, 'BUS_NOT_AVAILABLE', 'This bus has no owner assigned');
// //   const routes = await Route.find({ 'buses.busId': bus._id }).lean();

// //   const same = (a, b) => String(a).trim().toLowerCase() === b.toLowerCase();
// //   let distance = 0;
// //   for (const r of routes) {
// //     const from = r.stops.find((s) => same(s.name, v.source));
// //     const to = r.stops.find((s) => same(s.name, v.destination));
// //     if (from && to && to.distanceFromStartKm > from.distanceFromStartKm) {
// //       distance = to.distanceFromStartKm - from.distanceFromStartKm;
// //       break;
// //     }
// //   }
// //   if (!(distance > 0)) {
// //     throw new ApiError(400, 'DISTANCE_MISSING', 'This bus does not run between the selected stops');
// //   }
// //   console.log('DISTANCE:', distance);
// //   if (!(distance > 0)) {
// //     throw new ApiError(500, 'DISTANCE_MISSING', 'Route distance not found for this bus');
// //   }
// //   const journeyDate = seats.parseJourneyDate(v.journeyDate);
// //   if (seats.getDepartureAt(journeyDate, bus.busdeparturetime) <= new Date()) {
// //     throw new ApiError(400, 'BUS_DEPARTED', 'This bus has already departed');
// //   }

// //   await seats.getOrCreateInventory(bus, journeyDate);
// //   await releaseExpiredLocks({ busId: bus._id, journeyDate });   // reconcile stale locks first

// //   const _id = new mongoose.Types.ObjectId();                    // booking-group id, stored on every seat
// //   const bookingId = newBookingCode();
// //   const lockedUntil = new Date(Date.now() + LOCK_MINUTES * 60000);
// //   let pricing;

// //   // Validate + lock ALL seats in a single atomic document write: all or nothing.
// //   await seats.mutateInventory(bus._id, journeyDate, (inv) => {
// //     const seatMap = seats.toSeatMap(inv);

// //     const invalid = v.selectedSeats.filter((n) => !seatMap.has(n));
// //     if (invalid.length) throw new ApiError(400, 'INVALID_SEAT', 'Some seats do not exist on this bus', { seats: invalid });

// //     const unavailable = v.selectedSeats.filter((n) => seatMap.get(n).status !== 'AVAILABLE');
// //     if (unavailable.length) throw new ApiError(409, 'SEAT_UNAVAILABLE', 'Some seats are no longer available', { seats: unavailable });

// //     const badGender = v.passengers.filter((p) => seatMap.get(p.seatNumber).seatType === 'SLEEPER' && p.gender === 'OTHER');
// //     if (badGender.length) {
// //       throw new ApiError(400, 'SLEEPER_GENDER_REQUIRED', 'Sleeper berths require passenger gender MALE or FEMALE',
// //         { seats: badGender.map((p) => p.seatNumber) });
// //     }

// //     const conflicts = seats.findGenderConflicts(seatMap, v.passengers);
// //     if (conflicts.length) {
// //       throw new ApiError(409, 'GENDER_RESTRICTION',
// //         'Adjacent sleeper berths can have different genders only when booked together in the same booking', conflicts);
// //     }
// //     // console.log(body)
// //     let baseFare = 0;
// //     // const distance = Number(route.totalDistanceKm);
// //     for (const p of v.passengers) {
// //       // const seat = seatMap.get(p.seatNumber);

// //       baseFare += seats.priceFor(bus, seatMap.get(p.seatNumber).seatType) * distance;
// //     }
// //     console.log('before math round', baseFare, adminDiscount)
// //     // baseFare = Math.ceil(baseFare);
// //     // for (const p of v.passengers) baseFare += seats.priceFor(bus, seatMap.get(p.seatNumber).seatType);
// //     const coupon = v.couponCode ? priceRules.findCoupon(v.couponCode) : null;
// //     if (v.couponCode && !coupon) throw new ApiError(400, 'INVALID_COUPON', 'That coupon code is not valid');
// //     if (coupon && baseFare < coupon.min) {
// //       throw new ApiError(400, 'COUPON_NOT_APPLICABLE', `Coupon ${coupon.code} needs a fare of at least ${coupon.min}`);
// //     }
// //     const priceCoupon = adminDiscount > 0
// //       ? { code: 'ADMIN', flat: Number(adminDiscount), min: 0 }
// //       : coupon;
// //     const computed = priceRules.compute({ baseFare, busAc: bus.busAc, coupon: priceCoupon });
// //     console.log('COMPUTED', adminDiscount, priceCoupon, computed);
// //     // const computed = priceRules.compute({ baseFare, busAc: bus.busAc, coupon });
// //     console.log('PRICE CHECK', {
// //       adminDiscount,
// //       distance,
// //       baseFare,
// //       sent: v.totalAmount,
// //       computed,
// //     });
// //     if (v.totalAmount !== null && Math.abs(v.totalAmount - computed.totalAmount) > 0.01) {
// //       throw new ApiError(400, 'AMOUNT_MISMATCH', 'totalAmount does not match the server-side price', { expectedAmount: computed.totalAmount });
// //     }
// //     pricing = computed;
// //     for (const p of v.passengers) {
// //       const s = seatMap.get(p.seatNumber);
// //       s.status = 'LOCKED';
// //       s.gender = s.seatType === 'SLEEPER' ? p.gender : null;
// //       s.lockedUntil = lockedUntil;
// //       s.lockedBy = userId;
// //       s.bookingId = _id;
// //       s.passenger = { name: p.name, age: p.age, gender: p.gender };
// //     }
// //   });

// //   let booking;
// //   try {
// //     booking = await Booking.create({
// //       _id,
// //       bookingId,
// //       userId,
// //       busId: bus._id,
// //       organizationId: bus.admin_ID,
// //       transportType: 'BUS',
// //       transportId: bus._id,
// //       transportModel: 'busschema',
// //       journey: { source: v.source, destination: v.destination, departureDate: journeyDate, pickupPoint: v.pickupPoint, dropPoint: v.dropPoint },
// //       ticketDelivery: v.ticketDelivery || undefined,
// //       billingAddress: v.billingAddress || undefined,
// //       couponCode: v.couponCode || undefined,
// //       passengers: v.passengers.map((p) => ({ name: p.name, age: p.age, gender: p.gender, seatNumber: p.seatNumber })),
// //       pricing,
// //       bookingStatus: 'PENDING',
// //       paymentStatus: 'PENDING',
// //       lockExpiresAt: lockedUntil,
// //     });
// //   } catch (err) {
// //     // roll back the seat lock so nothing stays locked without a booking
// //     await seats.releaseBookingSeats({ _id, busId: bus._id, journey: { departureDate: journeyDate } });
// //     throw err;
// //   }
// //   // best effort: "Save this passenger for next time"
// //   await saveTravellersToProfile(userId, v.passengers).catch((e) => console.error('save passenger failed', e.message));
// //   return { booking, lockedUntil };
// // }
// async function createLockedBooking(userId, body, { requireAmount = false, adminDiscount = 0 } = {}) {
//   const v = validateBookingRequest(body, { requireAmount });
//   const bus = await Bus.findById(v.busId).lean();
//   if (!bus) throw new ApiError(404, 'BUS_NOT_FOUND', 'Bus not found');
//   if (!bus.admin_ID) throw new ApiError(400, 'BUS_NOT_AVAILABLE', 'This bus has no owner assigned');

//   const trip = await seats.findSegment(bus._id, v.source, v.destination);
//   const distance = trip.toKm - trip.fromKm;

//   const journeyDate = seats.parseJourneyDate(v.journeyDate);
//   const boardingAt = seats.getDepartureAt(journeyDate, bus.busdeparturetime).getTime() + trip.offsetMinutes * 60000;
//   if (boardingAt <= Date.now()) {
//     throw new ApiError(400, 'BUS_DEPARTED', 'This bus has already departed');
//   }

//   await seats.getOrCreateInventory(bus, journeyDate);
//   await releaseExpiredLocks({ busId: bus._id, journeyDate });   // reconcile stale locks first

//   const _id = new mongoose.Types.ObjectId();                    // booking-group id, stored on every segment
//   const bookingId = newBookingCode();
//   const lockedUntil = new Date(Date.now() + LOCK_MINUTES * 60000);
//   let pricing;

//   // Validate + lock ALL seats in a single atomic document write: all or nothing.
//   await seats.mutateInventory(bus._id, journeyDate, (inv) => {
//     const seatMap = seats.toSeatMap(inv);

//     const invalid = v.selectedSeats.filter((n) => !seatMap.has(n));
//     if (invalid.length) throw new ApiError(400, 'INVALID_SEAT', 'Some seats do not exist on this bus', { seats: invalid });

//     const unavailable = v.selectedSeats.filter((n) => !seats.isFree(seatMap.get(n), trip.fromKm, trip.toKm));
//     if (unavailable.length) throw new ApiError(409, 'SEAT_UNAVAILABLE', 'Some seats are no longer available', { seats: unavailable });

//     const badGender = v.passengers.filter((p) => seatMap.get(p.seatNumber).seatType === 'SLEEPER' && p.gender === 'OTHER');
//     if (badGender.length) {
//       throw new ApiError(400, 'SLEEPER_GENDER_REQUIRED', 'Sleeper berths require passenger gender MALE or FEMALE',
//         { seats: badGender.map((p) => p.seatNumber) });
//     }

//     const conflicts = seats.findGenderConflicts(seatMap, v.passengers, trip.fromKm, trip.toKm);
//     if (conflicts.length) {
//       throw new ApiError(409, 'GENDER_RESTRICTION',
//         'Adjacent sleeper berths can have different genders only when booked together in the same booking', conflicts);
//     }

//     let baseFare = 0;
//     for (const p of v.passengers) {
//       baseFare += seats.priceFor(bus, seatMap.get(p.seatNumber).seatType) * distance;
//     }

//     const coupon = v.couponCode ? priceRules.findCoupon(v.couponCode) : null;
//     if (v.couponCode && !coupon) throw new ApiError(400, 'INVALID_COUPON', 'That coupon code is not valid');
//     if (coupon && baseFare < coupon.min) {
//       throw new ApiError(400, 'COUPON_NOT_APPLICABLE', `Coupon ${coupon.code} needs a fare of at least ${coupon.min}`);
//     }
//     const priceCoupon = adminDiscount > 0 ? { code: 'ADMIN', flat: Number(adminDiscount), min: 0 } : coupon;
//     const computed = priceRules.compute({ baseFare, busAc: bus.busAc, coupon: priceCoupon });
//     if (v.totalAmount !== null && Math.abs(v.totalAmount - computed.totalAmount) > 0.01) {
//       throw new ApiError(400, 'AMOUNT_MISMATCH', 'totalAmount does not match the server-side price', { expectedAmount: computed.totalAmount });
//     }
//     pricing = computed;

//     for (const p of v.passengers) {
//       seats.lockSegment(seatMap.get(p.seatNumber), {
//         bookingId: _id, fromKm: trip.fromKm, toKm: trip.toKm, passenger: p, lockedUntil, userId,
//       });
//     }
//   });

//   let booking;
//   try {
//     booking = await Booking.create({
//       _id,
//       bookingId,
//       userId,
//       busId: bus._id,
//       organizationId: bus.admin_ID,
//       transportType: 'BUS',
//       transportId: bus._id,
//       transportModel: 'busschema',
//       journey: { source: v.source, destination: v.destination, departureDate: journeyDate, pickupPoint: v.pickupPoint, dropPoint: v.dropPoint },
//       ticketDelivery: v.ticketDelivery || undefined,
//       billingAddress: v.billingAddress || undefined,
//       couponCode: v.couponCode || undefined,
//       passengers: v.passengers.map((p) => ({ name: p.name, age: p.age, gender: p.gender, seatNumber: p.seatNumber })),
//       pricing,
//       bookingStatus: 'PENDING',
//       paymentStatus: 'PENDING',
//       lockExpiresAt: lockedUntil,
//     });
//   } catch (err) {
//     // roll back the seat lock so nothing stays locked without a booking
//     await seats.releaseBookingSeats({ _id, busId: bus._id, journey: { departureDate: journeyDate } });
//     throw err;
//   }
//   // best effort: "Save this passenger for next time"
//   await saveTravellersToProfile(userId, v.passengers).catch((e) => console.error('save passenger failed', e.message));
//   return { booking, lockedUntil };
// }
// async function createCounterBooking(userId, body, { adminDiscount = 0 } = {}) {
//   const { booking } = await createLockedBooking(userId, body, { requireAmount: true, adminDiscount });
//   try {
//     await withTxn(async (session) => {
//       await seats.mutateInventory(booking.busId, booking.journey.departureDate, (inv) => {
//         const mine = inv.seats.filter((s) => String(s.bookingId) === String(booking._id) && s.status === 'LOCKED');
//         if (mine.length !== booking.passengers.length) throw new ApiError(409, 'SEATS_NOT_HELD', 'Seats are no longer held');
//         mine.forEach((s) => { s.status = 'BOOKED'; s.lockedUntil = null; s.lockedBy = null; });
//       }, { session });
//       await Booking.updateOne({ _id: booking._id },
//         { $set: { bookingStatus: 'CONFIRMED', paymentStatus: 'SUCCESS' } }, { session });
//     });
//   } catch (err) {
//     await failBooking(booking._id, 'COUNTER_BOOKING_FAILED').catch(() => { });
//     throw err;
//   }
//   return booking;
// }
// async function saveTravellersToProfile(userId, passengers) {
//   for (const p of passengers.filter((x) => x.save)) {
//     const gender = p.gender[0] + p.gender.slice(1).toLowerCase();   // MALE -> Male
//     await User.updateOne(
//       { _id: userId, passengers: { $not: { $elemMatch: { name: p.name, passengerAge: p.age, passengerGender: gender } } } },
//       { $push: { passengers: { name: p.name, passengerAge: p.age, passengerGender: gender } } }
//     );
//   }
// }

// /* ------------------------------- razorpay order ------------------------------- */

// function orderResponse(payment) {
//   return {
//     orderId: payment.razorpayOrderId,
//     amount: Math.round(payment.amount * 100),   // paise
//     currency: payment.currency,
//     razorpayKey: process.env.RAZORPAY_KEY_ID,
//   };
// }

// async function createOrderForBooking(booking) {
//   if (booking.bookingStatus !== 'PENDING') throw new ApiError(409, 'BOOKING_NOT_PENDING', 'Booking is not awaiting payment');
//   if (booking.lockExpiresAt && booking.lockExpiresAt <= new Date()) {
//     throw new ApiError(409, 'LOCK_EXPIRED', 'Seat hold has expired. Please select seats again.');
//   }
//   if (booking.paymentId) {
//     const existing = await Payment.findById(booking.paymentId);
//     if (existing) return orderResponse(existing);
//   }

//   const order = await razorpay.orders.create({
//     amount: Math.round(booking.pricing.totalAmount * 100),
//     currency: booking.pricing.currency || 'INR',
//     receipt: booking.bookingId,
//     notes: { bookingId: booking.bookingId, busId: String(booking.busId) },
//   });

//   let payment;
//   try {
//     payment = await Payment.create({
//       bookingId: booking._id,
//       userId: booking.userId,
//       amount: booking.pricing.totalAmount,
//       currency: booking.pricing.currency || 'INR',
//       razorpayOrderId: order.id,
//       paymentStatus: 'PENDING',
//     });
//   } catch (err) {
//     if (err.code === 11000) {                       // concurrent call already created it
//       const existing = await Payment.findOne({ bookingId: booking._id });
//       if (existing) return orderResponse(existing);
//     }
//     throw err;
//   }
//   await Booking.updateOne({ _id: booking._id }, { $set: { paymentId: payment._id } });
//   return orderResponse(payment);
// }

// async function createBookingAndOrder(userId, body) {
//   const { booking, lockedUntil } = await createLockedBooking(userId, body, { requireAmount: true });
//   try {
//     const order = await createOrderForBooking(booking);
//     return { booking, lockedUntil, order };
//   } catch (err) {
//     await failBooking(booking._id, 'ORDER_CREATION_FAILED').catch((e) => console.error('rollback failed', e));
//     throw err;
//   }
// }

// async function findSuccessfulRazorpayPayment(orderId) {
//   const res = await razorpay.orders.fetchPayments(orderId);
//   const items = res.items || [];
//   const hit = items.find((p) => p.status === 'captured') || items.find((p) => p.status === 'authorized');
//   if (!hit) return null;
//   return hit.status === 'authorized' ? razorpay.payments.capture(hit.id, hit.amount, hit.currency) : hit;
// }

// async function fetchAndCapture(paymentId) {
//   let p = await razorpay.payments.fetch(paymentId);
//   if (p.status === 'authorized') p = await razorpay.payments.capture(paymentId, p.amount, p.currency);
//   return p;
// }

// async function refundLostSeats(booking, payment, rzp) {
//   let refund;
//   try {
//     refund = await razorpay.payments.refund(rzp.id, {
//       amount: rzp.amount,
//       speed: 'normal',
//       notes: { bookingId: booking.bookingId, reason: 'SEATS_NOT_HELD' },
//     });
//   } catch (err) {
//     console.error('AUTO-REFUND FAILED - manual action required', booking.bookingId, rzp.id, err);
//     await Payment.updateOne({ _id: payment._id }, { $set: { transactionId: rzp.id, failureReason: 'REFUND_FAILED_MANUAL_ACTION_REQUIRED' } });
//     throw new ApiError(502, 'REFUND_FAILED', 'Seats were released before payment completed and the automatic refund failed. Please contact support.');
//   }
//   await Payment.updateOne({ _id: payment._id }, {
//     $set: { paymentStatus: 'REFUNDED', transactionId: rzp.id, refundId: refund.id, refundAmount: payment.amount, refundedAt: new Date(), failureReason: 'SEATS_NOT_HELD' },
//   });
//   await Booking.updateOne({ _id: booking._id }, { $set: { bookingStatus: 'FAILED', paymentStatus: 'REFUNDED', failureReason: 'SEATS_NOT_HELD' } });
//   throw new ApiError(409, 'SEATS_LOST', 'Payment arrived after the seat hold ended and the seats were no longer available. A full refund has been initiated.');
// }

// /*
//  * The ONLY place where seats become BOOKED. Idempotent: verify endpoint, webhook, and the
//  * expiry job may all call it for the same payment; the end state is identical.
//  * `rzp` must be a payment entity fetched from Razorpay by the server, never from the client.
//  */
// async function confirmBooking(bookingKey, rzp) {
//   const booking = await Booking.findById(bookingKey);
//   const payment = booking && booking.paymentId ? await Payment.findById(booking.paymentId) : null;
//   if (!booking || !payment) throw new ApiError(404, 'BOOKING_NOT_FOUND', 'Booking or payment record not found');

//   if (payment.paymentStatus === 'SUCCESS' && booking.bookingStatus !== 'PENDING') {
//     return { booking, payment, alreadyConfirmed: true };
//   }
//   if (payment.paymentStatus === 'REFUNDED') {
//     throw new ApiError(409, 'PAYMENT_REFUNDED', 'This payment was refunded; the booking is not active');
//   }

//   const expectedAmount = Math.round(payment.amount * 100);
//   if (rzp.order_id !== payment.razorpayOrderId || rzp.status !== 'captured' ||
//     rzp.amount !== expectedAmount || rzp.currency !== payment.currency) {
//     throw new ApiError(400, 'PAYMENT_MISMATCH', 'Payment is not captured or does not match the order');
//   }

//   try {
//     console.log(booking)
//     await withTxn(async (session) => {
//       await seats.mutateInventory(booking.busId, booking.journey.departureDate, (inv) => {
//         const mine = inv.seats.filter((s) => String(s.bookingId) === String(booking._id) &&
//           (s.status === 'LOCKED' || s.status === 'BOOKED'));
//         if (mine.length !== booking.passengers.length) {
//           throw new ApiError(409, 'SEATS_NOT_HELD', 'Seats are no longer held by this booking');
//         }
//         mine.forEach((s) => { s.status = 'BOOKED'; s.lockedUntil = null; s.lockedBy = null; });
//       }, { session });

//       await Payment.updateOne({ _id: payment._id, paymentStatus: { $ne: 'SUCCESS' } }, {
//         $set: { transactionId: rzp.id, paymentMethod: METHODS[rzp.method] || 'OTHER', paymentStatus: 'SUCCESS', paidAt: new Date(), failureReason: null },
//       }, { session });
//       await Booking.updateOne({ _id: booking._id }, {
//         $set: { bookingStatus: 'CONFIRMED', paymentStatus: 'SUCCESS', failureReason: null },
//       }, { session });
//     });
//   } catch (err) {
//     if (err instanceof ApiError && err.code === 'SEATS_NOT_HELD') return refundLostSeats(booking, payment, rzp);
//     throw err;
//   }

//   return {
//     booking: await Booking.findById(booking._id),
//     payment: await Payment.findById(payment._id),
//     alreadyConfirmed: false,
//   };
// }

// // Client-called after Razorpay Checkout success.
// async function verifyPayment(userId, body) {
//   const { razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: signature } = body || {};
//   if (![orderId, paymentId, signature].every((x) => typeof x === 'string' && x)) {
//     throw new ApiError(400, 'VALIDATION_ERROR', 'razorpay_order_id, razorpay_payment_id and razorpay_signature are required');
//   }
//   const payment = await Payment.findOne({ razorpayOrderId: orderId });
//   if (!payment || String(payment.userId) !== String(userId)) throw new ApiError(404, 'PAYMENT_NOT_FOUND', 'Payment record not found');

//   const expected = hmacHex(process.env.RAZORPAY_KEY_SECRET, `${orderId}|${paymentId}`);
//   if (!safeEqualHex(signature, expected)) throw new ApiError(400, 'INVALID_SIGNATURE', 'Invalid payment signature');

//   const rzp = await fetchAndCapture(paymentId);
//   return confirmBooking(payment.bookingId, rzp);
// }

// /*
//  * Releases a PENDING booking's locked seats (payment failed / cancelled / expired).
//  * Safety: asks Razorpay first. If the order actually has a captured/authorized payment,
//  * the booking is confirmed instead. BOOKED seats are never released.
//  */
// async function failBooking(bookingKey, reason, detail) {
//   const booking = await Booking.findById(bookingKey);
//   if (!booking) throw new ApiError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
//   if (booking.bookingStatus !== 'PENDING') return { status: 'NOOP', booking };

//   const payment = booking.paymentId ? await Payment.findById(booking.paymentId) : null;
//   if (payment) {
//     const paid = await findSuccessfulRazorpayPayment(payment.razorpayOrderId);
//     if (paid) {
//       const r = await confirmBooking(booking._id, paid);
//       return { status: 'CONFIRMED', booking: r.booking };
//     }
//   }

//   const { booked } = await seats.releaseBookingSeats(booking);
//   if (booked > 0) return { status: 'NOOP', booking };           // a confirmation raced us; leave it alone

//   const updated = await Booking.findOneAndUpdate(
//     { _id: booking._id, bookingStatus: 'PENDING' },
//     { $set: { bookingStatus: 'FAILED', paymentStatus: 'FAILED', failureReason: reason } },
//     { new: true }
//   );
//   if (payment) {
//     await Payment.updateOne({ _id: payment._id, paymentStatus: 'PENDING' },
//       { $set: { paymentStatus: 'FAILED', failureReason: detail || reason } });
//   }
//   return { status: 'RELEASED', booking: updated || booking };
// }

// async function releaseExpiredLocks(scope = {}) {
//   const q = { bookingStatus: 'PENDING', lockExpiresAt: { $lte: new Date() } };
//   if (scope.busId) q.busId = scope.busId;
//   if (scope.journeyDate) q['journey.departureDate'] = scope.journeyDate;
//   const expired = await Booking.find(q).select('_id').limit(200).lean();

//   const summary = { released: 0, confirmedAfterCheck: 0, errors: 0, orphanSeatsReleased: 0 };
//   for (const b of expired) {
//     try {
//       const r = await failBooking(b._id, 'LOCK_EXPIRED');
//       if (r.status === 'RELEASED') summary.released++;
//       else if (r.status === 'CONFIRMED') summary.confirmedAfterCheck++;
//     } catch (err) {
//       summary.errors++;
//       console.error('Expiry handling failed for booking', String(b._id), err.message);
//     }
//   }
//   summary.orphanSeatsReleased = await seats.sweepOrphanLocks(scope);
//   return summary;
// }

// /* ---------------------------------- queries ---------------------------------- */

// async function findOwnedBooking(userId, key) {
//   const filter = mongoose.isValidObjectId(key) ? { _id: key } : { bookingId: String(key) };
//   const booking = await Booking.findOne({ ...filter, userId });
//   if (!booking) throw new ApiError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
//   return booking;
// }

// /* ------------------------------- cancellation ------------------------------- */

// async function cancelBooking(userId, key, reason) {
//   const booking = await findOwnedBooking(userId, key);
//   if (booking.bookingStatus === 'CANCELLED') throw new ApiError(409, 'ALREADY_CANCELLED', 'Booking is already cancelled');
//   if (booking.bookingStatus !== 'CONFIRMED') {
//     throw new ApiError(409, 'NOT_CANCELLABLE', 'Only confirmed bookings can be cancelled. Use /payments/failure for unpaid bookings.');
//   }

//   const bus = await Bus.findById(booking.busId).select('busdeparturetime').lean();
//   const departureAt = seats.getDepartureAt(booking.journey.departureDate, bus && bus.busdeparturetime);
//   const hours = (departureAt.getTime() - Date.now()) / 3600000;
//   if (hours <= 0) throw new ApiError(409, 'BUS_DEPARTED', 'The bus has already departed; the booking cannot be cancelled');

//   const refundPercent = policy.refundPercentFor(hours);
//   // refund is calculated on what the customer paid minus the (non-refundable) convenience fee
//   const refundable = booking.pricing.totalAmount - (booking.pricing.convenienceFee || 0);
//   const refundAmount = round2((refundable * refundPercent) / 100);

//   // Atomic claim: only one concurrent cancel request can win.
//   const claimed = await Booking.findOneAndUpdate(
//     { _id: booking._id, bookingStatus: 'CONFIRMED' },
//     {
//       $set: {
//         bookingStatus: 'CANCELLED', cancellation: {
//           cancelledAt: new Date(),
//           reason: String(reason || 'Cancelled by user').slice(0, 200),
//           refundAmount, refundPercent,
//           refundStatus: refundAmount > 0 ? 'PENDING' : 'NOT_REQUIRED',
//         }
//       }
//     },
//     { new: true }
//   );
//   if (!claimed) throw new ApiError(409, 'ALREADY_CANCELLED', 'Booking was just cancelled by another request');

//   await seats.releaseBookedSeats(booking);

//   if (refundAmount > 0) {
//     const payment = await Payment.findById(booking.paymentId);
//     let refund;
//     try {
//       refund = await razorpay.payments.refund(payment.transactionId, {
//         amount: Math.round(refundAmount * 100),
//         speed: 'normal',
//         notes: { bookingId: booking.bookingId, reason: 'USER_CANCELLATION' },
//       });
//     } catch (err) {
//       console.error('Refund failed', booking.bookingId, err);
//       await Booking.updateOne({ _id: booking._id }, { $set: { 'cancellation.refundStatus': 'FAILED' } });
//       throw new ApiError(502, 'REFUND_FAILED', 'Booking cancelled and seats released, but the refund could not be processed automatically. Please contact support.');
//     }
//     await Payment.updateOne({ _id: payment._id }, { $set: { paymentStatus: 'REFUNDED', refundId: refund.id, refundAmount, refundedAt: new Date() } });
//     await Booking.updateOne({ _id: booking._id }, { $set: { paymentStatus: 'REFUNDED', 'cancellation.refundStatus': 'PROCESSED', 'cancellation.refundId': refund.id } });
//   }
//   return { booking: await Booking.findById(booking._id), refundPercent, refundAmount };
// }

// module.exports = {
//   createLockedBooking,
//   createOrderForBooking,
//   createBookingAndOrder,
//   createCounterBooking,
//   confirmBooking,
//   verifyPayment,
//   failBooking,
//   releaseExpiredLocks,
//   findOwnedBooking,
//   cancelBooking,
//   fetchAndCapture,
//   findSuccessfulRazorpayPayment,

// };



const mongoose = require('mongoose');
const crypto = require('crypto');
const Bus = require('../Schema/BusSchema');
const Booking = require('../Schema/BookingSchema');
const Payment = require('../Schema/PaymentSchema');
const seats = require('./seatInventoryService');
const { razorpay, hmacHex, safeEqualHex } = require('./razorpayService');
const { ApiError } = require('../Utils/apiError');
const withTxn = require('../Utils/withTxn');
const policy = require('../Config/cancellationPolicy');
const priceRules = require('../Config/pricing');
const User = require('../Schema/UserProfileSchema');

const LOCK_MINUTES = Number(process.env.SEAT_LOCK_MINUTES || 10);
const MAX_SEATS = Number(process.env.MAX_SEATS_PER_BOOKING || 6);
const GENDERS = ['MALE', 'FEMALE', 'OTHER'];
const METHODS = { upi: 'UPI', card: 'CARD', netbanking: 'NET_BANKING', wallet: 'WALLET' };

const round2 = (n) => Math.round(n * 100) / 100;
const newBookingCode = () => 'BK' + Date.now().toString(36).toUpperCase() + crypto.randomBytes(3).toString('hex').toUpperCase();


function validateBookingRequest(body, { requireAmount }) {
  const errors = [];
  const b = body || {};
  if (!mongoose.isValidObjectId(b.busId)) errors.push('busId is invalid');
  if (typeof b.journeyDate !== 'string') errors.push('journeyDate is required (YYYY-MM-DD)');
  for (const f of ['source', 'destination']) {
    if (typeof b[f] !== 'string' || !b[f].trim()) errors.push(`${f} is required`);
  }

  const selected = Array.isArray(b.selectedSeats) ? b.selectedSeats.map((s) => String(s).trim().toUpperCase()) : [];
  if (!selected.length || selected.length > MAX_SEATS) errors.push(`selectedSeats must contain 1 to ${MAX_SEATS} seats`);
  if (new Set(selected).size !== selected.length) errors.push('selectedSeats contains duplicates');

  const rawPax = Array.isArray(b.passengers) ? b.passengers : [];
  if (rawPax.length !== selected.length) errors.push('passengers must contain exactly one entry per selected seat');
  const passengers = rawPax.map((p, i) => {
    const seatNumber = String((p && p.seatNumber) || '').trim().toUpperCase();
    const name = String((p && p.name) || '').trim();
    const gender = String((p && p.gender) || '').trim().toUpperCase();
    const age = Number(p && p.age);
    if (!selected.includes(seatNumber)) errors.push(`passengers[${i}].seatNumber must be one of selectedSeats`);
    if (name.length < 2 || name.length > 60) errors.push(`passengers[${i}].name must be 2-60 characters`);
    if (!Number.isInteger(age) || age < 1 || age > 120) errors.push(`passengers[${i}].age must be 1-120`);
    if (!GENDERS.includes(gender)) errors.push(`passengers[${i}].gender must be MALE, FEMALE or OTHER`);
    return { seatNumber, name, age, gender, save: Boolean(p && p.save) };
  });
  if (new Set(passengers.map((p) => p.seatNumber)).size !== passengers.length) errors.push('Two passengers share the same seat');

  let totalAmount = null;
  if (b.totalAmount !== undefined && b.totalAmount !== null) {
    totalAmount = Number(b.totalAmount);
    if (!Number.isFinite(totalAmount) || totalAmount <= 0) errors.push('totalAmount must be a positive number');
  } else if (requireAmount) {
    errors.push('totalAmount is required');
  }

  const text = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
  const PHONE = /^\+[1-9]\d{9,14}$/;

  let ticketDelivery = null;
  if (b.ticketDelivery) {
    const t = b.ticketDelivery;
    ticketDelivery = {
      sendSms: Boolean(t.sendSms), sendWhatsapp: Boolean(t.sendWhatsapp), sendEmail: Boolean(t.sendEmail),
      mobileno: text(t.mobileno, 20), email: text(t.email, 100).toLowerCase(),
      isWhatsapp: t.isWhatsapp === undefined ? undefined : Boolean(t.isWhatsapp), whatsappno: text(t.whatsappno, 20),
    };
    const d = ticketDelivery;
    if (!d.sendSms && !d.sendWhatsapp && !d.sendEmail) errors.push('ticketDelivery: choose at least one channel');
    if ((d.sendSms || d.sendWhatsapp) && !PHONE.test(d.mobileno)) errors.push('ticketDelivery.mobileno must be an international number like +919876543210');
    if (d.sendWhatsapp && d.isWhatsapp === false && !PHONE.test(d.whatsappno)) errors.push('ticketDelivery.whatsappno is invalid');
    if (d.sendEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email)) errors.push('ticketDelivery.email is invalid');
  }

  let billingAddress = null;
  if (b.billingAddress) {
    const a = b.billingAddress;
    billingAddress = { address: text(a.address, 200), city: text(a.city, 80), state: text(a.state, 80), pincode: text(String(a.pincode ?? ''), 6) };
    if (billingAddress.pincode && !/^[1-9][0-9]{5}$/.test(billingAddress.pincode)) errors.push('billingAddress.pincode must be 6 digits');
  }

  if (errors.length) throw new ApiError(400, 'VALIDATION_ERROR', 'Invalid request', errors);
  return {
    busId: String(b.busId),
    journeyDate: b.journeyDate,
    source: b.source.trim(),
    destination: b.destination.trim(),
    pickupPoint: text(b.pickupPoint, 200),
    dropPoint: text(b.dropPoint, 200),
    selectedSeats: selected,
    passengers,
    totalAmount,
    couponCode: text(b.couponCode, 30).toUpperCase() || null,
    ticketDelivery,
    billingAddress,
  };
}

/* ------------------------- lock seats + pending booking ------------------------- */

async function createLockedBooking(userId, body, { requireAmount = false, adminDiscount = 0 } = {}) {
  const v = validateBookingRequest(body, { requireAmount });
  const bus = await Bus.findById(v.busId).lean();
  if (!bus) throw new ApiError(404, 'BUS_NOT_FOUND', 'Bus not found');
  if (!bus.admin_ID) throw new ApiError(400, 'BUS_NOT_AVAILABLE', 'This bus has no owner assigned');

  const trip = await seats.findSegment(bus._id, v.source, v.destination);
  const distance = trip.toKm - trip.fromKm;

  const journeyDate = seats.parseJourneyDate(v.journeyDate);
  const boardingAt = seats.getDepartureAt(journeyDate, bus.busdeparturetime).getTime() + trip.offsetMinutes * 60000;
  // if (boardingAt <= Date.now()) {
  //   throw new ApiError(400, 'BUS_DEPARTED', 'This bus has already departed');
  // }
  if (boardingAt < Date.now() + 60 * 60000) {
    throw new ApiError(400, 'BOOKING_CLOSED', 'Booking closes 1 hour before departure');
  }

  await seats.getOrCreateInventory(bus, journeyDate);
  await releaseExpiredLocks({ busId: bus._id, journeyDate });   // reconcile stale locks first

  const _id = new mongoose.Types.ObjectId();                    // booking-group id, stored on every segment
  const bookingId = newBookingCode();
  const lockedUntil = new Date(Date.now() + LOCK_MINUTES * 60000);
  let pricing;

  // Validate + lock ALL seats in a single atomic document write: all or nothing.
  await seats.mutateInventory(bus._id, journeyDate, (inv) => {
    const seatMap = seats.toSeatMap(inv);

    const invalid = v.selectedSeats.filter((n) => !seatMap.has(n));
    if (invalid.length) throw new ApiError(400, 'INVALID_SEAT', 'Some seats do not exist on this bus', { seats: invalid });

    const unavailable = v.selectedSeats.filter((n) => !seats.isFree(seatMap.get(n), trip.fromKm, trip.toKm));
    if (unavailable.length) throw new ApiError(409, 'SEAT_UNAVAILABLE', 'Some seats are no longer available', { seats: unavailable });

    const badGender = v.passengers.filter((p) => seatMap.get(p.seatNumber).seatType === 'SLEEPER' && p.gender === 'OTHER');
    if (badGender.length) {
      throw new ApiError(400, 'SLEEPER_GENDER_REQUIRED', 'Sleeper berths require passenger gender MALE or FEMALE',
        { seats: badGender.map((p) => p.seatNumber) });
    }

    const conflicts = seats.findGenderConflicts(seatMap, v.passengers, trip.fromKm, trip.toKm);
    if (conflicts.length) {
      throw new ApiError(409, 'GENDER_RESTRICTION',
        'Adjacent sleeper berths can have different genders only when booked together in the same booking', conflicts);
    }

    let baseFare = 0;
    for (const p of v.passengers) {
      baseFare += seats.priceFor(bus, seatMap.get(p.seatNumber).seatType) * distance;
    }

    const coupon = v.couponCode ? priceRules.findCoupon(v.couponCode) : null;
    if (v.couponCode && !coupon) throw new ApiError(400, 'INVALID_COUPON', 'That coupon code is not valid');
    if (coupon && baseFare < coupon.min) {
      throw new ApiError(400, 'COUPON_NOT_APPLICABLE', `Coupon ${coupon.code} needs a fare of at least ${coupon.min}`);
    }
    const priceCoupon = adminDiscount > 0 ? { code: 'ADMIN', flat: Number(adminDiscount), min: 0 } : coupon;
    const computed = priceRules.compute({ baseFare, busAc: bus.busAc, coupon: priceCoupon });
    if (v.totalAmount !== null && Math.abs(v.totalAmount - computed.totalAmount) > 0.01) {
      throw new ApiError(400, 'AMOUNT_MISMATCH', 'totalAmount does not match the server-side price', { expectedAmount: computed.totalAmount });
    }
    pricing = computed;

    for (const p of v.passengers) {
      seats.lockSegment(seatMap.get(p.seatNumber), {
        bookingId: _id, fromKm: trip.fromKm, toKm: trip.toKm, passenger: p, lockedUntil, userId,
      });
    }
  });

  let booking;
  try {
    booking = await Booking.create({
      _id,
      bookingId,
      userId,
      busId: bus._id,
      organizationId: bus.admin_ID,
      transportType: 'BUS',
      transportId: bus._id,
      transportModel: 'busschema',
      journey: { source: v.source, destination: v.destination, departureDate: journeyDate, pickupPoint: v.pickupPoint, dropPoint: v.dropPoint },
      ticketDelivery: v.ticketDelivery || undefined,
      billingAddress: v.billingAddress || undefined,
      couponCode: v.couponCode || undefined,
      passengers: v.passengers.map((p) => ({ name: p.name, age: p.age, gender: p.gender, seatNumber: p.seatNumber })),
      pricing,
      bookingStatus: 'PENDING',
      paymentStatus: 'PENDING',
      lockExpiresAt: lockedUntil,
    });
  } catch (err) {
    // roll back the seat lock so nothing stays locked without a booking
    await seats.releaseBookingSeats({ _id, busId: bus._id, journey: { departureDate: journeyDate } });
    throw err;
  }
  // best effort: "Save this passenger for next time"
  await saveTravellersToProfile(userId, v.passengers).catch((e) => console.error('save passenger failed', e.message));
  return { booking, lockedUntil };
}

// Admin counter sale: cash is collected, so the held seats are confirmed without Razorpay.
async function createCounterBooking(userId, body, { adminDiscount = 0 } = {}) {
  const { booking } = await createLockedBooking(userId, body, { requireAmount: true, adminDiscount });
  try {
    await withTxn(async (session) => {
      await seats.mutateInventory(booking.busId, booking.journey.departureDate,
        (inv) => seats.confirmSegments(inv, booking._id, booking.passengers.length), { session });
      await Booking.updateOne({ _id: booking._id },
        { $set: { bookingStatus: 'CONFIRMED', paymentStatus: 'SUCCESS' } }, { session });
    });
  } catch (err) {
    await failBooking(booking._id, 'COUNTER_BOOKING_FAILED').catch(() => { });
    throw err;
  }
  return Booking.findById(booking._id);
}

async function saveTravellersToProfile(userId, passengers) {
  for (const p of passengers.filter((x) => x.save)) {
    const gender = p.gender[0] + p.gender.slice(1).toLowerCase();   // MALE -> Male
    await User.updateOne(
      { _id: userId, passengers: { $not: { $elemMatch: { name: p.name, passengerAge: p.age, passengerGender: gender } } } },
      { $push: { passengers: { name: p.name, passengerAge: p.age, passengerGender: gender } } }
    );
  }
}

/* ------------------------------- razorpay order ------------------------------- */

function orderResponse(payment) {
  return {
    orderId: payment.razorpayOrderId,
    amount: Math.round(payment.amount * 100),   // paise
    currency: payment.currency,
    razorpayKey: process.env.RAZORPAY_KEY_ID,
  };
}

async function createOrderForBooking(booking) {
  if (booking.bookingStatus !== 'PENDING') throw new ApiError(409, 'BOOKING_NOT_PENDING', 'Booking is not awaiting payment');
  if (booking.lockExpiresAt && booking.lockExpiresAt <= new Date()) {
    throw new ApiError(409, 'LOCK_EXPIRED', 'Seat hold has expired. Please select seats again.');
  }
  if (booking.paymentId) {
    const existing = await Payment.findById(booking.paymentId);
    if (existing) return orderResponse(existing);
  }

  const order = await razorpay.orders.create({
    amount: Math.round(booking.pricing.totalAmount * 100),
    currency: booking.pricing.currency || 'INR',
    receipt: booking.bookingId,
    notes: { bookingId: booking.bookingId, busId: String(booking.busId) },
  });

  let payment;
  try {
    payment = await Payment.create({
      bookingId: booking._id,
      userId: booking.userId,
      amount: booking.pricing.totalAmount,
      currency: booking.pricing.currency || 'INR',
      razorpayOrderId: order.id,
      paymentStatus: 'PENDING',
    });
  } catch (err) {
    if (err.code === 11000) {                       // concurrent call already created it
      const existing = await Payment.findOne({ bookingId: booking._id });
      if (existing) return orderResponse(existing);
    }
    throw err;
  }
  await Booking.updateOne({ _id: booking._id }, { $set: { paymentId: payment._id } });
  return orderResponse(payment);
}

async function createBookingAndOrder(userId, body, { adminDiscount = 0 } = {}) {
  const { booking, lockedUntil } = await createLockedBooking(userId, body, { requireAmount: true, adminDiscount });
  try {
    const order = await createOrderForBooking(booking);
    return { booking, lockedUntil, order };
  } catch (err) {
    await failBooking(booking._id, 'ORDER_CREATION_FAILED').catch((e) => console.error('rollback failed', e));
    throw err;
  }
}

async function findSuccessfulRazorpayPayment(orderId) {
  const res = await razorpay.orders.fetchPayments(orderId);
  const items = res.items || [];
  const hit = items.find((p) => p.status === 'captured') || items.find((p) => p.status === 'authorized');
  if (!hit) return null;
  return hit.status === 'authorized' ? razorpay.payments.capture(hit.id, hit.amount, hit.currency) : hit;
}

async function fetchAndCapture(paymentId) {
  let p = await razorpay.payments.fetch(paymentId);
  if (p.status === 'authorized') p = await razorpay.payments.capture(paymentId, p.amount, p.currency);
  return p;
}

async function refundLostSeats(booking, payment, rzp) {
  let refund;
  try {
    refund = await razorpay.payments.refund(rzp.id, {
      amount: rzp.amount,
      speed: 'normal',
      notes: { bookingId: booking.bookingId, reason: 'SEATS_NOT_HELD' },
    });
  } catch (err) {
    console.error('AUTO-REFUND FAILED - manual action required', booking.bookingId, rzp.id, err);
    await Payment.updateOne({ _id: payment._id }, { $set: { transactionId: rzp.id, failureReason: 'REFUND_FAILED_MANUAL_ACTION_REQUIRED' } });
    throw new ApiError(502, 'REFUND_FAILED', 'Seats were released before payment completed and the automatic refund failed. Please contact support.');
  }
  await Payment.updateOne({ _id: payment._id }, {
    $set: { paymentStatus: 'REFUNDED', transactionId: rzp.id, refundId: refund.id, refundAmount: payment.amount, refundedAt: new Date(), failureReason: 'SEATS_NOT_HELD' },
  });
  await Booking.updateOne({ _id: booking._id }, { $set: { bookingStatus: 'FAILED', paymentStatus: 'REFUNDED', failureReason: 'SEATS_NOT_HELD' } });
  throw new ApiError(409, 'SEATS_LOST', 'Payment arrived after the seat hold ended and the seats were no longer available. A full refund has been initiated.');
}

/*
 * Where an online booking's seats become BOOKED. Idempotent: verify endpoint, webhook, and the
 * expiry job may all call it for the same payment; the end state is identical.
 * `rzp` must be a payment entity fetched from Razorpay by the server, never from the client.
 */
async function confirmBooking(bookingKey, rzp) {
  const booking = await Booking.findById(bookingKey);
  const payment = booking && booking.paymentId ? await Payment.findById(booking.paymentId) : null;
  if (!booking || !payment) throw new ApiError(404, 'BOOKING_NOT_FOUND', 'Booking or payment record not found');

  if (payment.paymentStatus === 'SUCCESS' && booking.bookingStatus !== 'PENDING') {
    return { booking, payment, alreadyConfirmed: true };
  }
  if (payment.paymentStatus === 'REFUNDED') {
    throw new ApiError(409, 'PAYMENT_REFUNDED', 'This payment was refunded; the booking is not active');
  }

  const expectedAmount = Math.round(payment.amount * 100);
  if (rzp.order_id !== payment.razorpayOrderId || rzp.status !== 'captured' ||
    rzp.amount !== expectedAmount || rzp.currency !== payment.currency) {
    throw new ApiError(400, 'PAYMENT_MISMATCH', 'Payment is not captured or does not match the order');
  }

  try {
    await withTxn(async (session) => {
      await seats.mutateInventory(booking.busId, booking.journey.departureDate,
        (inv) => seats.confirmSegments(inv, booking._id, booking.passengers.length), { session });

      await Payment.updateOne({ _id: payment._id, paymentStatus: { $ne: 'SUCCESS' } }, {
        $set: { transactionId: rzp.id, paymentMethod: METHODS[rzp.method] || 'OTHER', paymentStatus: 'SUCCESS', paidAt: new Date(), failureReason: null },
      }, { session });
      await Booking.updateOne({ _id: booking._id }, {
        $set: { bookingStatus: 'CONFIRMED', paymentStatus: 'SUCCESS', failureReason: null },
      }, { session });
    });
  } catch (err) {
    if (err instanceof ApiError && err.code === 'SEATS_NOT_HELD') return refundLostSeats(booking, payment, rzp);
    throw err;
  }

  return {
    booking: await Booking.findById(booking._id),
    payment: await Payment.findById(payment._id),
    alreadyConfirmed: false,
  };
}

// Client-called after Razorpay Checkout success.
async function verifyPayment(userId, body) {
  const { razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: signature } = body || {};
  if (![orderId, paymentId, signature].every((x) => typeof x === 'string' && x)) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'razorpay_order_id, razorpay_payment_id and razorpay_signature are required');
  }
  const payment = await Payment.findOne({ razorpayOrderId: orderId });
  if (!payment || String(payment.userId) !== String(userId)) throw new ApiError(404, 'PAYMENT_NOT_FOUND', 'Payment record not found');

  const expected = hmacHex(process.env.RAZORPAY_KEY_SECRET, `${orderId}|${paymentId}`);
  if (!safeEqualHex(signature, expected)) throw new ApiError(400, 'INVALID_SIGNATURE', 'Invalid payment signature');

  const rzp = await fetchAndCapture(paymentId);
  return confirmBooking(payment.bookingId, rzp);
}

/*
 * Releases a PENDING booking's locked seats (payment failed / cancelled / expired).
 * Safety: asks Razorpay first. If the order actually has a captured/authorized payment,
 * the booking is confirmed instead. BOOKED seats are never released.
 */
async function failBooking(bookingKey, reason, detail) {
  const booking = await Booking.findById(bookingKey);
  if (!booking) throw new ApiError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
  if (booking.bookingStatus !== 'PENDING') return { status: 'NOOP', booking };

  const payment = booking.paymentId ? await Payment.findById(booking.paymentId) : null;
  if (payment) {
    const paid = await findSuccessfulRazorpayPayment(payment.razorpayOrderId);
    if (paid) {
      const r = await confirmBooking(booking._id, paid);
      return { status: 'CONFIRMED', booking: r.booking };
    }
  }

  const { booked } = await seats.releaseBookingSeats(booking);
  if (booked > 0) return { status: 'NOOP', booking };           // a confirmation raced us; leave it alone

  const updated = await Booking.findOneAndUpdate(
    { _id: booking._id, bookingStatus: 'PENDING' },
    { $set: { bookingStatus: 'FAILED', paymentStatus: 'FAILED', failureReason: reason } },
    { new: true }
  );
  if (payment) {
    await Payment.updateOne({ _id: payment._id, paymentStatus: 'PENDING' },
      { $set: { paymentStatus: 'FAILED', failureReason: detail || reason } });
  }
  return { status: 'RELEASED', booking: updated || booking };
}

async function releaseExpiredLocks(scope = {}) {
  const q = { bookingStatus: 'PENDING', lockExpiresAt: { $lte: new Date() } };
  if (scope.busId) q.busId = scope.busId;
  if (scope.journeyDate) q['journey.departureDate'] = scope.journeyDate;
  const expired = await Booking.find(q).select('_id').limit(200).lean();

  const summary = { released: 0, confirmedAfterCheck: 0, errors: 0, orphanSeatsReleased: 0 };
  for (const b of expired) {
    try {
      const r = await failBooking(b._id, 'LOCK_EXPIRED');
      if (r.status === 'RELEASED') summary.released++;
      else if (r.status === 'CONFIRMED') summary.confirmedAfterCheck++;
    } catch (err) {
      summary.errors++;
      console.error('Expiry handling failed for booking', String(b._id), err.message);
    }
  }
  summary.orphanSeatsReleased = await seats.sweepOrphanLocks(scope);
  return summary;
}

/* ---------------------------------- queries ---------------------------------- */

async function findOwnedBooking(userId, key) {
  const filter = mongoose.isValidObjectId(key) ? { _id: key } : { bookingId: String(key) };
  const booking = await Booking.findOne({ ...filter, userId });
  if (!booking) throw new ApiError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
  return booking;
}

/* ------------------------------- cancellation ------------------------------- */

async function cancelBooking(userId, key, reason) {
  const booking = await findOwnedBooking(userId, key);
  if (booking.bookingStatus === 'CANCELLED') throw new ApiError(409, 'ALREADY_CANCELLED', 'Booking is already cancelled');
  if (booking.bookingStatus !== 'CONFIRMED') {
    throw new ApiError(409, 'NOT_CANCELLABLE', 'Only confirmed bookings can be cancelled. Use /payments/failure for unpaid bookings.');
  }

  const bus = await Bus.findById(booking.busId).select('busdeparturetime').lean();
  const departureAt = seats.getDepartureAt(booking.journey.departureDate, bus && bus.busdeparturetime);
  const hours = (departureAt.getTime() - Date.now()) / 3600000;
  if (hours <= 0) throw new ApiError(409, 'BUS_DEPARTED', 'The bus has already departed; the booking cannot be cancelled');

  const refundPercent = policy.refundPercentFor(hours);
  // refund is calculated on what the customer paid minus the (non-refundable) convenience fee
  const refundable = booking.pricing.totalAmount - (booking.pricing.convenienceFee || 0);
  const refundAmount = round2((refundable * refundPercent) / 100);

  // Atomic claim: only one concurrent cancel request can win.
  const claimed = await Booking.findOneAndUpdate(
    { _id: booking._id, bookingStatus: 'CONFIRMED' },
    {
      $set: {
        bookingStatus: 'CANCELLED', cancellation: {
          cancelledAt: new Date(),
          reason: String(reason || 'Cancelled by user').slice(0, 200),
          refundAmount, refundPercent,
          refundStatus: refundAmount > 0 ? 'PENDING' : 'NOT_REQUIRED',
        }
      }
    },
    { new: true }
  );
  if (!claimed) throw new ApiError(409, 'ALREADY_CANCELLED', 'Booking was just cancelled by another request');

  await seats.releaseBookedSeats(booking);

  // counter (cash) bookings have no paymentId: their refund stays PENDING to be paid by hand
  if (refundAmount > 0 && booking.paymentId) {
    const payment = await Payment.findById(booking.paymentId);
    let refund;
    try {
      refund = await razorpay.payments.refund(payment.transactionId, {
        amount: Math.round(refundAmount * 100),
        speed: 'normal',
        notes: { bookingId: booking.bookingId, reason: 'USER_CANCELLATION' },
      });
    } catch (err) {
      console.error('Refund failed', booking.bookingId, err);
      await Booking.updateOne({ _id: booking._id }, { $set: { 'cancellation.refundStatus': 'FAILED' } });
      throw new ApiError(502, 'REFUND_FAILED', 'Booking cancelled and seats released, but the refund could not be processed automatically. Please contact support.');
    }
    await Payment.updateOne({ _id: payment._id }, { $set: { paymentStatus: 'REFUNDED', refundId: refund.id, refundAmount, refundedAt: new Date() } });
    await Booking.updateOne({ _id: booking._id }, { $set: { paymentStatus: 'REFUNDED', 'cancellation.refundStatus': 'PROCESSED', 'cancellation.refundId': refund.id } });
  }
  return { booking: await Booking.findById(booking._id), refundPercent, refundAmount };
}

module.exports = {
  createLockedBooking,
  createOrderForBooking,
  createBookingAndOrder,
  createCounterBooking,
  confirmBooking,
  verifyPayment,
  failBooking,
  releaseExpiredLocks,
  findOwnedBooking,
  cancelBooking,
  fetchAndCapture,
  findSuccessfulRazorpayPayment,
};