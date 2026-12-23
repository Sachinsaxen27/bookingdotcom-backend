const mongoose = require('mongoose');
const Bus = require('../Schema/BusSchema');
const Inventory = require('../Schema/BusSeatInventorySchema');
const seats = require('../Services/seatInventoryService');
const flow = require('../Services/bookingFlowService');
const getUserId = require('../Utils/authUser');
const { ApiError, handle } = require('../Utils/apiError');

async function loadBus(busId) {
  if (!mongoose.isValidObjectId(busId)) throw new ApiError(400, 'VALIDATION_ERROR', 'busId is invalid');
  const bus = await Bus.findById(busId).lean();
  if (!bus) throw new ApiError(404, 'BUS_NOT_FOUND', 'Bus not found');
  return bus;
}
const loadTrip = async (bus, { source, destination }) =>
  (source && destination ? seats.findSegment(bus._id, source, destination) : {});

// 1. POST /seats/inventory  (admin)  { busId, journeyDate, days? }
exports.generateInventory = handle(async (req, res) => {
  const { busId, journeyDate } = req.body || {};
  const days = Math.min(Math.max(Number((req.body || {}).days) || 1, 1), 30);
  const bus = await loadBus(busId);
  const start = seats.parseJourneyDate(journeyDate);
  const results = [];
  for (let i = 0; i < days; i++) {
    const d = new Date(start.getTime() + i * 86400000);
    const { inventory, created } = await seats.getOrCreateInventory(bus, d);
    results.push({ journeyDate: d.toISOString().slice(0, 10), inventoryId: inventory._id, totalSeats: inventory.seats.length, created });
  }
  res.status(201).json({ success: true, inventories: results });
});

// 2. GET /seats?busId=&journeyDate=
exports.getSeats = handle(async (req, res) => {
  const bus = await loadBus(req.query.busId);
  const trip = await loadTrip(bus, req.query);
  const journeyDate = seats.parseJourneyDate(req.query.journeyDate);
  const { inventory } = await seats.getOrCreateInventory(bus, journeyDate);
  await flow.releaseExpiredLocks({ busId: bus._id, journeyDate }).catch((e) => console.error('lock cleanup failed', e.message));
  const fresh = await Inventory.findById(inventory._id);
  res.json({
    success: true,
    busId: bus._id,
    journeyDate: req.query.journeyDate,
    seats: seats.describeSeats(fresh, bus, trip.fromKm, trip.toKm),
    // seats: seats.describeSeats(fresh, bus),
  });
});

// 3. GET /seats/availability?busId=&journeyDate=
exports.getAvailability = handle(async (req, res) => {
  const bus = await loadBus(req.query.busId);
const trip = await loadTrip(bus, req.query);
  const journeyDate = seats.parseJourneyDate(req.query.journeyDate);
  await seats.getOrCreateInventory(bus, journeyDate);
  await flow.releaseExpiredLocks({ busId: bus._id, journeyDate }).catch((e) => console.error('lock cleanup failed', e.message));
  const inv = await Inventory.findOne({ busId: bus._id, journeyDate });
  const all = seats.describeSeats(inv, bus, trip.fromKm, trip.toKm);
  // const all = seats.describeSeats(inv, bus);
  const available = all.filter((s) => s.status === 'AVAILABLE');
  res.json({
    success: true,
    summary: {
      total: all.length,
      available: available.length,
      locked: all.filter((s) => s.status === 'LOCKED').length,
      booked: all.filter((s) => s.status === 'BOOKED').length,
    },
    rule: 'allowedGenders lists the genders a single booking may place on that sleeper berth when booking it ALONE. ' +
      'If both adjacent berths are selected in the same booking, any gender mix is allowed.',
    availableSeats: available.map((s) => ({
      seatNumber: s.seatNumber, seatType: s.seatType, deck: s.deck, price: s.price,
      adjacentSeats: s.adjacentSeats, allowedGenders: s.allowedGenders,
    })),
  });
});

// 4. POST /seats/lock  (auth)  -> locks seats + creates a PENDING booking, no Razorpay order yet
exports.lockSeats = handle(async (req, res) => {
  const userId = getUserId(req);
  const { booking, lockedUntil } = await flow.createLockedBooking(userId, req.body, { requireAmount: false });
  res.status(201).json({
    success: true,
    message: 'Seats locked. Create the payment order before the lock expires.',
    bookingId: booking.bookingId,
    bookingObjectId: booking._id,
    lockedUntil,
    seats: booking.passengers.map((p) => p.seatNumber),
    pricing: booking.pricing,
  });
});
