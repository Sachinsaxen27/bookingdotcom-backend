const Inventory = require('../Schema/BusSeatInventorySchema');
const Booking = require('../Schema/BookingSchema');
const { buildSeatLayout } = require('../Config/seatLayout');
const { ApiError } = require('../Utils/apiError');

const IST_OFFSET_MS = 330 * 60 * 1000;

/* ---------------------------------- dates ---------------------------------- */

// "2026-12-25" -> Date(2026-12-25T00:00:00Z). Rejects past dates (IST) and far-future dates.
function parseJourneyDate(input) {
  if (typeof input !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(input)) {
    throw new ApiError(400, 'INVALID_DATE', 'journeyDate must be in YYYY-MM-DD format');
  }
  const d = new Date(`${input}T00:00:00.000Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== input) {
    throw new ApiError(400, 'INVALID_DATE', 'journeyDate is not a valid calendar date');
  }
  const todayIST = new Date(Date.now() + IST_OFFSET_MS).toISOString().slice(0, 10);
  if (input < todayIST) throw new ApiError(400, 'PAST_DATE', 'journeyDate cannot be in the past');
  const maxDays = Number(process.env.MAX_ADVANCE_BOOKING_DAYS || 120);
  if (d.getTime() > Date.parse(`${todayIST}T00:00:00Z`) + maxDays * 86400000) {
    throw new ApiError(400, 'DATE_TOO_FAR', `Bookings open only ${maxDays} days in advance`);
  }
  return d;
}

// Combines journeyDate with bus.busdeparturetime ("22:30" or "10:30 PM"), interpreted as IST.
// If the time can't be parsed, departure falls back to 00:00 IST of the journey date.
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
 * Safe read-modify-write on ONE inventory document.
 * The mutator validates and edits seats in memory; save() only succeeds if nobody else
 * changed the document in the meantime (optimistic concurrency). Otherwise the whole
 * read/validate/modify cycle is repeated, so two users can never lock the same seat,
 * and the gender rule is always evaluated against the latest state.
 * All seats change in ONE document write, so there are never partial locks.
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

function resetSeat(seat) {
  seat.status = 'AVAILABLE';
  seat.gender = null;
  seat.lockedUntil = null;
  seat.lockedBy = null;
  seat.bookingId = null;
  seat.passenger = null;
}

function priceFor(bus, seatType) {
  const price = seatType === 'SLEEPER' ? bus.bussleeperprice : bus.bussittingprice;
  if (typeof price !== 'number' || !(price > 0)) {
    throw new ApiError(422, 'PRICE_NOT_CONFIGURED', `No ${seatType.toLowerCase()} price configured for this bus`);
  }
  return price;
}

/* ---------------------------- gender restriction ---------------------------- */
/*
 * For every requested SLEEPER berth, look at each adjacent berth (from the explicit adjacency map):
 *  - adjacent berth is part of THIS request  -> allowed (same booking group, any gender mix)
 *  - adjacent berth is free                   -> allowed
 *  - adjacent berth is LOCKED/BOOKED by ANOTHER booking with a different gender -> conflict
 * A seat that is not in the current request always belongs to a different booking, so the
 * same userId never bypasses the rule across separate requests.
 */
function findGenderConflicts(seatMap, passengers) {
  const requested = new Set(passengers.map((p) => p.seatNumber));
  const conflicts = [];
  for (const p of passengers) {
    const seat = seatMap.get(p.seatNumber);
    if (!seat || seat.seatType !== 'SLEEPER') continue;
    for (const adjNo of seat.adjacentSeats) {
      if (requested.has(adjNo)) continue;
      const adj = seatMap.get(adjNo);
      if (adj && adj.status !== 'AVAILABLE' && adj.gender && adj.gender !== p.gender) {
        conflicts.push({
          seatNumber: p.seatNumber,
          requestedGender: p.gender,
          adjacentSeat: adjNo,
          adjacentSeatGender: adj.gender,
        });
      }
    }
  }
  return conflicts;
}

function allowedGendersFor(seat, seatMap) {
  if (seat.seatType !== 'SLEEPER') return null;           // no restriction for seater seats
  if (seat.status !== 'AVAILABLE') return [];
  let allowed = ['MALE', 'FEMALE'];
  for (const adjNo of seat.adjacentSeats) {
    const adj = seatMap.get(adjNo);
    if (adj && adj.status !== 'AVAILABLE' && adj.gender) allowed = allowed.filter((g) => g === adj.gender);
  }
  return allowed;
}

function describeSeats(inv, bus) {
  const seatMap = toSeatMap(inv);
  return inv.seats.map((s) => ({
    seatNumber: s.seatNumber,
    seatType: s.seatType,
    deck: s.deck,
    row: s.row,
    position: s.position,
    adjacentSeats: s.adjacentSeats,
    status: s.status,
    gender: s.status === 'AVAILABLE' ? null : s.gender,   // no passenger names are exposed
    lockedUntil: s.status === 'LOCKED' ? s.lockedUntil : null,
    price: s.seatType === 'SLEEPER' ? bus.bussleeperprice : bus.bussittingprice,
    allowedGenders: allowedGendersFor(s, seatMap),
  }));
}

/* ------------------------------ release helpers ----------------------------- */

// Releases only LOCKED seats of this booking. BOOKED seats are never touched.
async function releaseBookingSeats(booking, { session = null } = {}) {
  try {
    return await mutateInventory(booking.busId, booking.journey.departureDate, (inv) => {
      let released = 0;
      let booked = 0;
      for (const s of inv.seats) {
        if (String(s.bookingId) !== String(booking._id)) continue;
        if (s.status === 'LOCKED') { resetSeat(s); released++; }
        else if (s.status === 'BOOKED') booked++;
      }
      return { released, booked };
    }, { session });
  } catch (err) {
    if (err instanceof ApiError && err.code === 'INVENTORY_NOT_FOUND') return { released: 0, booked: 0 };
    throw err;
  }
}

// Used by cancellation: frees BOOKED seats of this booking.
async function releaseBookedSeats(booking, { session = null } = {}) {
  return mutateInventory(booking.busId, booking.journey.departureDate, (inv) => {
    let released = 0;
    for (const s of inv.seats) {
      if (String(s.bookingId) === String(booking._id) && s.status === 'BOOKED') { resetSeat(s); released++; }
    }
    return { released };
  }, { session });
}

// Frees expired locks that have no PENDING booking behind them (e.g. server crashed
// between locking and creating the booking). Locks that belong to a PENDING booking are
// never freed here; they go through failBooking(), which first checks Razorpay.
async function sweepOrphanLocks({ busId, journeyDate } = {}) {
  const now = new Date();
  const q = { seats: { $elemMatch: { status: 'LOCKED', lockedUntil: { $lte: now } } } };
  if (busId) q.busId = busId;
  if (journeyDate) q.journeyDate = journeyDate;
  const invs = await Inventory.find(q).select('busId journeyDate').limit(500).lean();

  let released = 0;
  for (const { busId: b, journeyDate: d } of invs) {
    await mutateInventory(b, d, async (inv) => {
      const expired = inv.seats.filter((s) => s.status === 'LOCKED' && s.lockedUntil && s.lockedUntil <= now);
      const ids = [...new Set(expired.map((s) => s.bookingId).filter(Boolean).map(String))];
      const pending = ids.length
        ? await Booking.find({ _id: { $in: ids }, bookingStatus: 'PENDING' }).select('_id').lean()
        : [];
      const pendingSet = new Set(pending.map((p) => String(p._id)));
      for (const s of expired) {
        if (!s.bookingId || !pendingSet.has(String(s.bookingId))) { resetSeat(s); released++; }
      }
    });
  }
  return released;
}

module.exports = {
  parseJourneyDate,
  getDepartureAt,
  getOrCreateInventory,
  mutateInventory,
  toSeatMap,
  resetSeat,
  priceFor,
  findGenderConflicts,
  allowedGendersFor,
  describeSeats,
  releaseBookingSeats,
  releaseBookedSeats,
  sweepOrphanLocks,
};
