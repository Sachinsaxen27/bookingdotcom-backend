// const Inventory = require('../Schema/BusSeatInventorySchema');
// const Booking = require('../Schema/BookingSchema');
// const { buildSeatLayout } = require('../Config/seatLayout');
// const { ApiError } = require('../Utils/apiError');

// const IST_OFFSET_MS = 330 * 60 * 1000;

// /* ---------------------------------- dates ---------------------------------- */

// // "2026-12-25" -> Date(2026-12-25T00:00:00Z). Rejects past dates (IST) and far-future dates.
// function parseJourneyDate(input) {
//   if (typeof input !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(input)) {
//     throw new ApiError(400, 'INVALID_DATE', 'journeyDate must be in YYYY-MM-DD format');
//   }
//   const d = new Date(`${input}T00:00:00.000Z`);
//   if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== input) {
//     throw new ApiError(400, 'INVALID_DATE', 'journeyDate is not a valid calendar date');
//   }
//   const todayIST = new Date(Date.now() + IST_OFFSET_MS).toISOString().slice(0, 10);
//   if (input < todayIST) throw new ApiError(400, 'PAST_DATE', 'journeyDate cannot be in the past');
//   const maxDays = Number(process.env.MAX_ADVANCE_BOOKING_DAYS || 120);
//   if (d.getTime() > Date.parse(`${todayIST}T00:00:00Z`) + maxDays * 86400000) {
//     throw new ApiError(400, 'DATE_TOO_FAR', `Bookings open only ${maxDays} days in advance`);
//   }
//   return d;
// }

// // Combines journeyDate with bus.busdeparturetime ("22:30" or "10:30 PM"), interpreted as IST.
// // If the time can't be parsed, departure falls back to 00:00 IST of the journey date.
// function getDepartureAt(journeyDate, timeStr) {
//   let h = 0;
//   let m = 0;
//   const t = /^\s*(\d{1,2}):(\d{2})\s*(am|pm)?\s*$/i.exec(timeStr || '');
//   if (t) {
//     h = Number(t[1]);
//     m = Number(t[2]);
//     const ap = t[3] && t[3].toLowerCase();
//     if (ap === 'pm' && h < 12) h += 12;
//     if (ap === 'am' && h === 12) h = 0;
//   }
//   return new Date(journeyDate.getTime() + (h * 60 + m) * 60000 - IST_OFFSET_MS);
// }

// /* -------------------------------- inventory -------------------------------- */

// async function getOrCreateInventory(bus, journeyDate) {
//   const filter = { busId: bus._id, journeyDate };
//   let inv = await Inventory.findOne(filter);
//   if (inv) return { inventory: inv, created: false };
//   const seats = buildSeatLayout(bus);
//   try {
//     inv = await Inventory.create({ busId: bus._id, journeyDate, seats });
//     return { inventory: inv, created: true };
//   } catch (err) {
//     if (err.code === 11000) return { inventory: await Inventory.findOne(filter), created: false };
//     throw err;
//   }
// }

// /*
//  * Safe read-modify-write on ONE inventory document.
//  * The mutator validates and edits seats in memory; save() only succeeds if nobody else
//  * changed the document in the meantime (optimistic concurrency). Otherwise the whole
//  * read/validate/modify cycle is repeated, so two users can never lock the same seat,
//  * and the gender rule is always evaluated against the latest state.
//  * All seats change in ONE document write, so there are never partial locks.
//  */
// async function mutateInventory(busId, journeyDate, mutator, { session = null, retries = 6 } = {}) {
//   for (let attempt = 0; attempt <= retries; attempt++) {
//     const inv = await Inventory.findOne({ busId, journeyDate }).session(session);
//     if (!inv) throw new ApiError(404, 'INVENTORY_NOT_FOUND', 'Seat inventory does not exist for this bus and date');
//     const result = await mutator(inv);
//     try {
//       await inv.save({ session });
//       return result;
//     } catch (err) {
//       if (err.name === 'VersionError') {
//         if (attempt < retries) continue;
//         throw new ApiError(409, 'SEAT_CONTENTION', 'These seats are being booked by other users right now. Please retry.');
//       }
//       throw err;
//     }
//   }
// }

// const toSeatMap = (inv) => new Map(inv.seats.map((s) => [s.seatNumber, s]));

// function resetSeat(seat) {
//   seat.status = 'AVAILABLE';
//   seat.gender = null;
//   seat.lockedUntil = null;
//   seat.lockedBy = null;
//   seat.bookingId = null;
//   seat.passenger = null;
// }

// function priceFor(bus, seatType) {
//   const price = seatType === 'SLEEPER' ? bus.bussleeperprice : bus.bussittingprice;
//   if (typeof price !== 'number' || !(price > 0)) {
//     throw new ApiError(422, 'PRICE_NOT_CONFIGURED', `No ${seatType.toLowerCase()} price configured for this bus`);
//   }
//   return price;
// }

// /* ---------------------------- gender restriction ---------------------------- */
// /*
//  * For every requested SLEEPER berth, look at each adjacent berth (from the explicit adjacency map):
//  *  - adjacent berth is part of THIS request  -> allowed (same booking group, any gender mix)
//  *  - adjacent berth is free                   -> allowed
//  *  - adjacent berth is LOCKED/BOOKED by ANOTHER booking with a different gender -> conflict
//  * A seat that is not in the current request always belongs to a different booking, so the
//  * same userId never bypasses the rule across separate requests.
//  */
// function findGenderConflicts(seatMap, passengers) {
//   const requested = new Set(passengers.map((p) => p.seatNumber));
//   const conflicts = [];
//   for (const p of passengers) {
//     const seat = seatMap.get(p.seatNumber);
//     if (!seat || seat.seatType !== 'SLEEPER') continue;
//     for (const adjNo of seat.adjacentSeats) {
//       if (requested.has(adjNo)) continue;
//       const adj = seatMap.get(adjNo);
//       if (adj && adj.status !== 'AVAILABLE' && adj.gender && adj.gender !== p.gender) {
//         conflicts.push({
//           seatNumber: p.seatNumber,
//           requestedGender: p.gender,
//           adjacentSeat: adjNo,
//           adjacentSeatGender: adj.gender,
//         });
//       }
//     }
//   }
//   return conflicts;
// }

// function allowedGendersFor(seat, seatMap) {
//   if (seat.seatType !== 'SLEEPER') return null;           // no restriction for seater seats
//   if (seat.status !== 'AVAILABLE') return [];
//   let allowed = ['MALE', 'FEMALE'];
//   for (const adjNo of seat.adjacentSeats) {
//     const adj = seatMap.get(adjNo);
//     if (adj && adj.status !== 'AVAILABLE' && adj.gender) allowed = allowed.filter((g) => g === adj.gender);
//   }
//   return allowed;
// }

// function describeSeats(inv, bus) {
//   const seatMap = toSeatMap(inv);
//   return inv.seats.map((s) => ({
//     seatNumber: s.seatNumber,
//     seatType: s.seatType,
//     deck: s.deck,
//     row: s.row,
//     position: s.position,
//     adjacentSeats: s.adjacentSeats,
//     status: s.status,
//     gender: s.status === 'AVAILABLE' ? null : s.gender,   // no passenger names are exposed
//     lockedUntil: s.status === 'LOCKED' ? s.lockedUntil : null,
//     price: s.seatType === 'SLEEPER' ? bus.bussleeperprice : bus.bussittingprice,
//     allowedGenders: allowedGendersFor(s, seatMap),
//   }));
// }

// /* ------------------------------ release helpers ----------------------------- */

// // Releases only LOCKED seats of this booking. BOOKED seats are never touched.
// async function releaseBookingSeats(booking, { session = null } = {}) {
//   try {
//     return await mutateInventory(booking.busId, booking.journey.departureDate, (inv) => {
//       let released = 0;
//       let booked = 0;
//       for (const s of inv.seats) {
//         if (String(s.bookingId) !== String(booking._id)) continue;
//         if (s.status === 'LOCKED') { resetSeat(s); released++; }
//         else if (s.status === 'BOOKED') booked++;
//       }
//       return { released, booked };
//     }, { session });
//   } catch (err) {
//     if (err instanceof ApiError && err.code === 'INVENTORY_NOT_FOUND') return { released: 0, booked: 0 };
//     throw err;
//   }
// }

// // Used by cancellation: frees BOOKED seats of this booking.
// async function releaseBookedSeats(booking, { session = null } = {}) {
//   return mutateInventory(booking.busId, booking.journey.departureDate, (inv) => {
//     let released = 0;
//     for (const s of inv.seats) {
//       if (String(s.bookingId) === String(booking._id) && s.status === 'BOOKED') { resetSeat(s); released++; }
//     }
//     return { released };
//   }, { session });
// }

// // Frees expired locks that have no PENDING booking behind them (e.g. server crashed
// // between locking and creating the booking). Locks that belong to a PENDING booking are
// // never freed here; they go through failBooking(), which first checks Razorpay.
// async function sweepOrphanLocks({ busId, journeyDate } = {}) {
//   const now = new Date();
//   const q = { seats: { $elemMatch: { status: 'LOCKED', lockedUntil: { $lte: now } } } };
//   if (busId) q.busId = busId;
//   if (journeyDate) q.journeyDate = journeyDate;
//   const invs = await Inventory.find(q).select('busId journeyDate').limit(500).lean();

//   let released = 0;
//   for (const { busId: b, journeyDate: d } of invs) {
//     await mutateInventory(b, d, async (inv) => {
//       const expired = inv.seats.filter((s) => s.status === 'LOCKED' && s.lockedUntil && s.lockedUntil <= now);
//       const ids = [...new Set(expired.map((s) => s.bookingId).filter(Boolean).map(String))];
//       const pending = ids.length
//         ? await Booking.find({ _id: { $in: ids }, bookingStatus: 'PENDING' }).select('_id').lean()
//         : [];
//       const pendingSet = new Set(pending.map((p) => String(p._id)));
//       for (const s of expired) {
//         if (!s.bookingId || !pendingSet.has(String(s.bookingId))) { resetSeat(s); released++; }
//       }
//     });
//   }
//   return released;
// }

// module.exports = {
//   parseJourneyDate,
//   getDepartureAt,
//   getOrCreateInventory,
//   mutateInventory,
//   toSeatMap,
//   resetSeat,
//   priceFor,
//   findGenderConflicts,
//   allowedGendersFor,
//   describeSeats,
//   releaseBookingSeats,
//   releaseBookedSeats,
//   sweepOrphanLocks,
// };
// const Inventory = require('../Schema/BusSeatInventorySchema');
// const Booking = require('../Schema/BookingSchema');
// const Route = require('../Schema/BusRoutesSchema');
// const { buildSeatLayout } = require('../Config/seatLayout');
// const { ApiError } = require('../Utils/apiError');

// const IST_OFFSET_MS = 330 * 60 * 1000;
// const WHOLE_ROUTE = 1000000; // km, larger than any route
// const ALIASES = { delhi: 'new delhi' };

// /* ---------------------------------- dates ---------------------------------- */

// // A passenger boarding after midnight is on a bus that started 1 or 2 days earlier,
// // so recent past dates are allowed. The booking's departure check rejects departed buses.
// function parseJourneyDate(input) {
//   if (typeof input !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(input)) {
//     throw new ApiError(400, 'INVALID_DATE', 'journeyDate must be in YYYY-MM-DD format');
//   }
//   const d = new Date(`${input}T00:00:00.000Z`);
//   if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== input) {
//     throw new ApiError(400, 'INVALID_DATE', 'journeyDate is not a valid calendar date');
//   }
//   const today = Date.parse(`${new Date(Date.now() + IST_OFFSET_MS).toISOString().slice(0, 10)}T00:00:00Z`);
//   if (d.getTime() < today - 2 * 86400000) throw new ApiError(400, 'PAST_DATE', 'journeyDate cannot be in the past');
//   const maxDays = Number(process.env.MAX_ADVANCE_BOOKING_DAYS || 120);
//   if (d.getTime() > today + maxDays * 86400000) {
//     throw new ApiError(400, 'DATE_TOO_FAR', `Bookings open only ${maxDays} days in advance`);
//   }
//   return d;
// }

// // Time the bus leaves its first stop, interpreted as IST.
// function getDepartureAt(journeyDate, timeStr) {
//   let h = 0;
//   let m = 0;
//   const t = /^\s*(\d{1,2}):(\d{2})\s*(am|pm)?\s*$/i.exec(timeStr || '');
//   if (t) {
//     h = Number(t[1]);
//     m = Number(t[2]);
//     const ap = t[3] && t[3].toLowerCase();
//     if (ap === 'pm' && h < 12) h += 12;
//     if (ap === 'am' && h === 12) h = 0;
//   }
//   return new Date(journeyDate.getTime() + (h * 60 + m) * 60000 - IST_OFFSET_MS);
// }

// /* --------------------------------- segments -------------------------------- */

// // Where a passenger gets on and off, measured from the start of the route.
// async function findSegment(busId, source, destination) {
//   const clean = (s) => {
//     const name = String(s || '').trim().toLowerCase();
//     return ALIASES[name] || name;
//   };
//   const routes = await Route.find({ 'buses.busId': busId }).lean();
//   for (const r of routes) {
//     const from = r.stops.find((s) => clean(s.name) === clean(source));
//     const to = r.stops.find((s) => clean(s.name) === clean(destination));
//     if (from && to && to.distanceFromStartKm > from.distanceFromStartKm) {
//       return { fromKm: from.distanceFromStartKm, toKm: to.distanceFromStartKm, offsetMinutes: from.offsetMinutes || 0 };
//     }
//   }
//   throw new ApiError(400, 'DISTANCE_MISSING', 'This bus does not run between the selected stops');
// }

// // Getting off at a stop and another passenger boarding there is not an overlap.
// const overlapping = (seat, fromKm, toKm) => seat.segments.filter((s) => s.fromKm < toKm && s.toKm > fromKm);
// const isFree = (seat, fromKm, toKm) => overlapping(seat, fromKm, toKm).length === 0;

// function lockSegment(seat, { bookingId, fromKm, toKm, passenger, lockedUntil, userId }) {
//   seat.segments.push({
//     bookingId, fromKm, toKm, lockedUntil,
//     status: 'LOCKED',
//     lockedBy: userId,
//     gender: seat.seatType === 'SLEEPER' ? passenger.gender : null,
//     passenger: { name: passenger.name, age: passenger.age, gender: passenger.gender },
//   });
// }

// // Turns a booking's held stretches into sold ones. Call inside mutateInventory.
// function confirmSegments(inv, bookingId, expectedCount) {
//   const mine = inv.seats.flatMap((s) => s.segments.filter((g) => String(g.bookingId) === String(bookingId)));
//   if (mine.length !== expectedCount) throw new ApiError(409, 'SEATS_NOT_HELD', 'Seats are no longer held by this booking');
//   mine.forEach((g) => { g.status = 'BOOKED'; g.lockedUntil = null; g.lockedBy = null; });
// }

// // Removes the segments that match; returns how many were removed.
// function removeSegments(seat, matches) {
//   const remove = seat.segments.filter(matches);
//   remove.forEach((g) => seat.segments.pull(g));
//   return remove.length;
// }

// /* -------------------------------- inventory -------------------------------- */

// async function getOrCreateInventory(bus, journeyDate) {
//   const filter = { busId: bus._id, journeyDate };
//   let inv = await Inventory.findOne(filter);
//   if (inv) return { inventory: inv, created: false };
//   const seats = buildSeatLayout(bus);
//   try {
//     inv = await Inventory.create({ busId: bus._id, journeyDate, seats });
//     return { inventory: inv, created: true };
//   } catch (err) {
//     if (err.code === 11000) return { inventory: await Inventory.findOne(filter), created: false };
//     throw err;
//   }
// }

// /*
//  * Safe read-modify-write on ONE inventory document. save() only succeeds if nobody else
//  * changed the document in the meantime, otherwise the whole cycle is repeated, so two
//  * users can never hold overlapping stretches of the same seat.
//  */
// async function mutateInventory(busId, journeyDate, mutator, { session = null, retries = 6 } = {}) {
//   for (let attempt = 0; attempt <= retries; attempt++) {
//     const inv = await Inventory.findOne({ busId, journeyDate }).session(session);
//     if (!inv) throw new ApiError(404, 'INVENTORY_NOT_FOUND', 'Seat inventory does not exist for this bus and date');
//     const result = await mutator(inv);
//     try {
//       await inv.save({ session });
//       return result;
//     } catch (err) {
//       if (err.name === 'VersionError') {
//         if (attempt < retries) continue;
//         throw new ApiError(409, 'SEAT_CONTENTION', 'These seats are being booked by other users right now. Please retry.');
//       }
//       throw err;
//     }
//   }
// }

// const toSeatMap = (inv) => new Map(inv.seats.map((s) => [s.seatNumber, s]));

// function priceFor(bus, seatType) {
//   const price = seatType === 'SLEEPER' ? bus.bussleeperprice : bus.bussittingprice;
//   if (typeof price !== 'number' || !(price > 0)) {
//     throw new ApiError(422, 'PRICE_NOT_CONFIGURED', `No ${seatType.toLowerCase()} price configured for this bus`);
//   }
//   return price;
// }

// /* ---------------------------- gender restriction ---------------------------- */
// // Neighbouring sleeper berths are compared only where the two trips overlap.
// function findGenderConflicts(seatMap, passengers, fromKm = 0, toKm = WHOLE_ROUTE) {
//   const requested = new Set(passengers.map((p) => p.seatNumber));
//   const conflicts = [];
//   for (const p of passengers) {
//     const seat = seatMap.get(p.seatNumber);
//     if (!seat || seat.seatType !== 'SLEEPER') continue;
//     for (const adjNo of seat.adjacentSeats) {
//       if (requested.has(adjNo)) continue;
//       const adj = seatMap.get(adjNo);
//       const other = adj && overlapping(adj, fromKm, toKm).find((g) => g.gender && g.gender !== p.gender);
//       if (other) {
//         conflicts.push({ seatNumber: p.seatNumber, requestedGender: p.gender, adjacentSeat: adjNo, adjacentSeatGender: other.gender });
//       }
//     }
//   }
//   return conflicts;
// }

// function allowedGendersFor(seat, seatMap, fromKm = 0, toKm = WHOLE_ROUTE) {
//   if (seat.seatType !== 'SLEEPER') return null;
//   if (!isFree(seat, fromKm, toKm)) return [];
//   let allowed = ['MALE', 'FEMALE'];
//   for (const adjNo of seat.adjacentSeats) {
//     const adj = seatMap.get(adjNo);
//     if (!adj) continue;
//     for (const g of overlapping(adj, fromKm, toKm)) {
//       if (g.gender) allowed = allowed.filter((x) => x === g.gender);
//     }
//   }
//   return allowed;
// }

// // Seat status for one stretch. Without fromKm and toKm it covers the whole route.
// function describeSeats(inv, bus, fromKm = 0, toKm = WHOLE_ROUTE) {
//   const seatMap = toSeatMap(inv);
//   return inv.seats.map((s) => {
//     const taken = overlapping(s, fromKm, toKm);
//     const sold = taken.find((g) => g.status === 'BOOKED');
//     const held = sold || taken[0];
//     return {
//       seatNumber: s.seatNumber,
//       seatType: s.seatType,
//       deck: s.deck,
//       row: s.row,
//       position: s.position,
//       adjacentSeats: s.adjacentSeats,
//       status: held ? held.status : 'AVAILABLE',
//       gender: held ? held.gender : null,
//       lockedUntil: held && !sold ? held.lockedUntil : null,
//       price: s.seatType === 'SLEEPER' ? bus.bussleeperprice : bus.bussittingprice,
//       allowedGenders: allowedGendersFor(s, seatMap, fromKm, toKm),
//     };
//   });
// }

// /* ------------------------------ release helpers ----------------------------- */

// // Releases only the LOCKED stretches of this booking.
// async function releaseBookingSeats(booking, { session = null } = {}) {
//   try {
//     return await mutateInventory(booking.busId, booking.journey.departureDate, (inv) => {
//       let released = 0;
//       let booked = 0;
//       const mine = (g) => String(g.bookingId) === String(booking._id);
//       for (const s of inv.seats) {
//         released += removeSegments(s, (g) => mine(g) && g.status === 'LOCKED');
//         booked += s.segments.filter((g) => mine(g) && g.status === 'BOOKED').length;
//       }
//       return { released, booked };
//     }, { session });
//   } catch (err) {
//     if (err instanceof ApiError && err.code === 'INVENTORY_NOT_FOUND') return { released: 0, booked: 0 };
//     throw err;
//   }
// }

// // Used by cancellation: frees the BOOKED stretches of this booking.
// async function releaseBookedSeats(booking, { session = null } = {}) {
//   return mutateInventory(booking.busId, booking.journey.departureDate, (inv) => {
//     let released = 0;
//     for (const s of inv.seats) {
//       released += removeSegments(s, (g) => String(g.bookingId) === String(booking._id) && g.status === 'BOOKED');
//     }
//     return { released };
//   }, { session });
// }

// // Frees expired locks that have no PENDING booking behind them.
// async function sweepOrphanLocks({ busId, journeyDate } = {}) {
//   const now = new Date();
//   const q = { 'seats.segments': { $elemMatch: { status: 'LOCKED', lockedUntil: { $lte: now } } } };
//   if (busId) q.busId = busId;
//   if (journeyDate) q.journeyDate = journeyDate;
//   const invs = await Inventory.find(q).select('busId journeyDate').limit(500).lean();
//   const expired = (g) => g.status === 'LOCKED' && g.lockedUntil && g.lockedUntil <= now;

//   let released = 0;
//   for (const { busId: b, journeyDate: d } of invs) {
//     await mutateInventory(b, d, async (inv) => {
//       const ids = [...new Set(inv.seats.flatMap((s) => s.segments.filter(expired).map((g) => String(g.bookingId))))];
//       const pending = ids.length
//         ? await Booking.find({ _id: { $in: ids }, bookingStatus: 'PENDING' }).select('_id').lean()
//         : [];
//       const keep = new Set(pending.map((p) => String(p._id)));
//       for (const s of inv.seats) released += removeSegments(s, (g) => expired(g) && !keep.has(String(g.bookingId)));
//     });
//   }
//   return released;
// }

// module.exports = {
//   parseJourneyDate,
//   getDepartureAt,
//   findSegment,
//   isFree,
//   lockSegment,
//   confirmSegments,
//   getOrCreateInventory,
//   mutateInventory,
//   toSeatMap,
//   priceFor,
//   findGenderConflicts,
//   allowedGendersFor,
//   describeSeats,
//   releaseBookingSeats,
//   releaseBookedSeats,
//   sweepOrphanLocks,
// };



const Inventory = require('../Schema/BusSeatInventorySchema');
const Booking = require('../Schema/BookingSchema');
const Route = require('../Schema/BusRoutesSchema');
const { buildSeatLayout } = require('../Config/seatLayout');
const { ApiError } = require('../Utils/apiError');

const IST_OFFSET_MS = 330 * 60 * 1000;
const WHOLE_ROUTE = 1000000; // km, larger than any route
const ALIASES = { delhi: 'new delhi' };

/* ---------------------------------- dates ---------------------------------- */

// A passenger boarding after midnight is on a bus that started 1 or 2 days earlier,
// so recent past dates are allowed. The booking's departure check rejects departed buses.
function parseJourneyDate(input) {
  if (typeof input !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(input)) {
    throw new ApiError(400, 'INVALID_DATE', 'journeyDate must be in YYYY-MM-DD format');
  }
  const d = new Date(`${input}T00:00:00.000Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== input) {
    throw new ApiError(400, 'INVALID_DATE', 'journeyDate is not a valid calendar date');
  }
  const today = Date.parse(`${new Date(Date.now() + IST_OFFSET_MS).toISOString().slice(0, 10)}T00:00:00Z`);
  if (d.getTime() < today - 2 * 86400000) throw new ApiError(400, 'PAST_DATE', 'journeyDate cannot be in the past');
  const maxDays = Number(process.env.MAX_ADVANCE_BOOKING_DAYS || 120);
  if (d.getTime() > today + maxDays * 86400000) {
    throw new ApiError(400, 'DATE_TOO_FAR', `Bookings open only ${maxDays} days in advance`);
  }
  return d;
}

// Time the bus leaves its first stop, interpreted as IST.
function getDepartureAt(journeyDate, timeStr) {
  let h = 0;
  let m = 0;
  const t = /^\s*(\d{1,2}):(\d{2})\s*(am|pm)?\s*$/i.exec(timeStr || '');
  if (t) {
    h = Number(t[1]);
    m = Number(t[2]);
    const ap = t[3] && t[3].toLowerCase();
    if (ap === 'pm' && h < 12) h += 12;
    if (ap === 'am' && h === 12) h = 0;
  }
  return new Date(journeyDate.getTime() + (h * 60 + m) * 60000 - IST_OFFSET_MS);
}

/* --------------------------------- segments -------------------------------- */

// Where a passenger gets on and off, measured from the start of the route.
async function findSegment(busId, source, destination) {
  const clean = (s) => {
    const name = String(s || '').trim().toLowerCase();
    return ALIASES[name] || name;
  };
  const routes = await Route.find({ 'buses.busId': busId }).lean();
  for (const r of routes) {
    const from = r.stops.find((s) => clean(s.name) === clean(source));
    const to = r.stops.find((s) => clean(s.name) === clean(destination));
    if (from && to && to.distanceFromStartKm > from.distanceFromStartKm) {
      return { fromKm: from.distanceFromStartKm, toKm: to.distanceFromStartKm, offsetMinutes: from.offsetMinutes || 0 };
    }
  }
  throw new ApiError(400, 'DISTANCE_MISSING', 'This bus does not run between the selected stops');
}

// Getting off at a stop and another passenger boarding there is not an overlap.
const overlapping = (seat, fromKm, toKm) => seat.segments.filter((s) => s.fromKm < toKm && s.toKm > fromKm);
const isFree = (seat, fromKm, toKm) => overlapping(seat, fromKm, toKm).length === 0;

function lockSegment(seat, { bookingId, fromKm, toKm, passenger, lockedUntil, userId }) {
  seat.segments.push({
    bookingId, fromKm, toKm, lockedUntil,
    status: 'LOCKED',
    lockedBy: userId,
    gender: seat.seatType === 'SLEEPER' ? passenger.gender : null,
    passenger: { name: passenger.name, age: passenger.age, gender: passenger.gender },
  });
}

// Turns a booking's held stretches into sold ones. Call inside mutateInventory.
function confirmSegments(inv, bookingId, expectedCount) {
  const mine = inv.seats.flatMap((s) => s.segments.filter((g) => String(g.bookingId) === String(bookingId)));
  if (mine.length !== expectedCount) throw new ApiError(409, 'SEATS_NOT_HELD', 'Seats are no longer held by this booking');
  mine.forEach((g) => { g.status = 'BOOKED'; g.lockedUntil = null; g.lockedBy = null; });
}

// Removes the segments that match; returns how many were removed.
function removeSegments(seat, matches) {
  const keep = seat.segments.filter((g) => !matches(g));
  const removed = seat.segments.length - keep.length;
  // assign a new list: pull() can miss subdocuments that have no _id
  if (removed) seat.segments = keep;
  return removed;
}

/* -------------------------------- inventory -------------------------------- */

async function getOrCreateInventory(bus, journeyDate) {
  const filter = { busId: bus._id, journeyDate };
  let inv = await Inventory.findOne(filter);
  if (inv) return { inventory: inv, created: false };
  const seats = buildSeatLayout(bus);
  try {
    inv = await Inventory.create({ busId: bus._id, journeyDate, seats });
    return { inventory: inv, created: true };
  } catch (err) {
    if (err.code === 11000) return { inventory: await Inventory.findOne(filter), created: false };
    throw err;
  }
}

/*
 * Safe read-modify-write on ONE inventory document. save() only succeeds if nobody else
 * changed the document in the meantime, otherwise the whole cycle is repeated, so two
 * users can never hold overlapping stretches of the same seat.
 */
async function mutateInventory(busId, journeyDate, mutator, { session = null, retries = 6 } = {}) {
  for (let attempt = 0; attempt <= retries; attempt++) {
    const inv = await Inventory.findOne({ busId, journeyDate }).session(session);
    if (!inv) throw new ApiError(404, 'INVENTORY_NOT_FOUND', 'Seat inventory does not exist for this bus and date');
    const result = await mutator(inv);
    try {
      await inv.save({ session });
      return result;
    } catch (err) {
      if (err.name === 'VersionError') {
        if (attempt < retries) continue;
        throw new ApiError(409, 'SEAT_CONTENTION', 'These seats are being booked by other users right now. Please retry.');
      }
      throw err;
    }
  }
}

const toSeatMap = (inv) => new Map(inv.seats.map((s) => [s.seatNumber, s]));

function priceFor(bus, seatType) {
  const price = seatType === 'SLEEPER' ? bus.bussleeperprice : bus.bussittingprice;
  if (typeof price !== 'number' || !(price > 0)) {
    throw new ApiError(422, 'PRICE_NOT_CONFIGURED', `No ${seatType.toLowerCase()} price configured for this bus`);
  }
  return price;
}

/* ---------------------------- gender restriction ---------------------------- */
// Neighbouring sleeper berths are compared only where the two trips overlap.
function findGenderConflicts(seatMap, passengers, fromKm = 0, toKm = WHOLE_ROUTE) {
  const requested = new Set(passengers.map((p) => p.seatNumber));
  const conflicts = [];
  for (const p of passengers) {
    const seat = seatMap.get(p.seatNumber);
    if (!seat || seat.seatType !== 'SLEEPER') continue;
    for (const adjNo of seat.adjacentSeats) {
      if (requested.has(adjNo)) continue;
      const adj = seatMap.get(adjNo);
      const other = adj && overlapping(adj, fromKm, toKm).find((g) => g.gender && g.gender !== p.gender);
      if (other) {
        conflicts.push({ seatNumber: p.seatNumber, requestedGender: p.gender, adjacentSeat: adjNo, adjacentSeatGender: other.gender });
      }
    }
  }
  return conflicts;
}

function allowedGendersFor(seat, seatMap, fromKm = 0, toKm = WHOLE_ROUTE) {
  if (seat.seatType !== 'SLEEPER') return null;
  if (!isFree(seat, fromKm, toKm)) return [];
  let allowed = ['MALE', 'FEMALE'];
  for (const adjNo of seat.adjacentSeats) {
    const adj = seatMap.get(adjNo);
    if (!adj) continue;
    for (const g of overlapping(adj, fromKm, toKm)) {
      if (g.gender) allowed = allowed.filter((x) => x === g.gender);
    }
  }
  return allowed;
}

// Seat status for one stretch. Without fromKm and toKm it covers the whole route.
function describeSeats(inv, bus, fromKm = 0, toKm = WHOLE_ROUTE) {
  const seatMap = toSeatMap(inv);
  return inv.seats.map((s) => {
    const taken = overlapping(s, fromKm, toKm);
    const sold = taken.find((g) => g.status === 'BOOKED');
    const held = sold || taken[0];
    return {
      seatNumber: s.seatNumber,
      seatType: s.seatType,
      deck: s.deck,
      row: s.row,
      position: s.position,
      adjacentSeats: s.adjacentSeats,
      status: held ? held.status : 'AVAILABLE',
      gender: held ? held.gender : null,
      lockedUntil: held && !sold ? held.lockedUntil : null,
      price: s.seatType === 'SLEEPER' ? bus.bussleeperprice : bus.bussittingprice,
      allowedGenders: allowedGendersFor(s, seatMap, fromKm, toKm),
    };
  });
}

/* ------------------------------ release helpers ----------------------------- */

// Releases only the LOCKED stretches of this booking.
async function releaseBookingSeats(booking, { session = null } = {}) {
  try {
    return await mutateInventory(booking.busId, booking.journey.departureDate, (inv) => {
      let released = 0;
      let booked = 0;
      const mine = (g) => String(g.bookingId) === String(booking._id);
      for (const s of inv.seats) {
        released += removeSegments(s, (g) => mine(g) && g.status === 'LOCKED');
        booked += s.segments.filter((g) => mine(g) && g.status === 'BOOKED').length;
      }
      return { released, booked };
    }, { session });
  } catch (err) {
    if (err instanceof ApiError && err.code === 'INVENTORY_NOT_FOUND') return { released: 0, booked: 0 };
    throw err;
  }
}

// Used by cancellation: frees the BOOKED stretches of this booking.
async function releaseBookedSeats(booking, { session = null } = {}) {
  return mutateInventory(booking.busId, booking.journey.departureDate, (inv) => {
    let released = 0;
    for (const s of inv.seats) {
      released += removeSegments(s, (g) => String(g.bookingId) === String(booking._id) && g.status === 'BOOKED');
    }
    return { released };
  }, { session });
}

// Frees expired locks that have no PENDING booking behind them.
async function sweepOrphanLocks({ busId, journeyDate } = {}) {
  const now = new Date();
  const q = { 'seats.segments': { $elemMatch: { status: 'LOCKED', lockedUntil: { $lte: now } } } };
  if (busId) q.busId = busId;
  if (journeyDate) q.journeyDate = journeyDate;
  const invs = await Inventory.find(q).select('busId journeyDate').limit(500).lean();
  const expired = (g) => g.status === 'LOCKED' && g.lockedUntil && g.lockedUntil <= now;

  let released = 0;
  for (const { busId: b, journeyDate: d } of invs) {
    await mutateInventory(b, d, async (inv) => {
      const ids = [...new Set(inv.seats.flatMap((s) => s.segments.filter(expired).map((g) => String(g.bookingId))))];
      const pending = ids.length
        ? await Booking.find({ _id: { $in: ids }, bookingStatus: 'PENDING' }).select('_id').lean()
        : [];
      const keep = new Set(pending.map((p) => String(p._id)));
      for (const s of inv.seats) released += removeSegments(s, (g) => expired(g) && !keep.has(String(g.bookingId)));
    });
  }
  return released;
}

module.exports = {
  parseJourneyDate,
  getDepartureAt,
  findSegment,
  isFree,
  lockSegment,
  confirmSegments,
  getOrCreateInventory,
  mutateInventory,
  toSeatMap,
  priceFor,
  findGenderConflicts,
  allowedGendersFor,
  describeSeats,
  releaseBookingSeats,
  releaseBookedSeats,
  sweepOrphanLocks,
};