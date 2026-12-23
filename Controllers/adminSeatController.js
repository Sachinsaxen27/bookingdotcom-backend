const mongoose = require('mongoose');
const Bus = require('../Schema/BusSchema');
const Inventory = require('../Schema/BusSeatInventorySchema');
const seats = require('../Services/seatInventoryService');
const flow = require('../Services/bookingFlowService');
const { ApiError, handle } = require('../Utils/apiError');

// Check this against what AdminProfileMiddleware puts on req.
function getAdminId(req) {
  const id = req.admin?._id || req.admin?.id || req.user;
  if (!id) throw new ApiError(401, 'UNAUTHORIZED', 'Admin not identified');
  return id;
}

// GET /admin/buses
exports.listBuses = handle(async (req, res) => {
  const data = await Bus.find({ admin_ID: getAdminId(req), busStatus: { $ne: false } })
    .select('busNumber operator busType busAc busTotalSeat busdeparturetime')
    .sort({ busdeparturetime: 1 })
    .lean();
  res.json({ success: true, data });
});

// GET /admin/seats?busId=&journeyDate=YYYY-MM-DD
// exports.getSeats = handle(async (req, res) => {
//   const { busId, journeyDate } = req.query;
//   console.log('enter',getAdminId(req))
//   if (!mongoose.isValidObjectId(busId)) throw new ApiError(400, 'VALIDATION_ERROR', 'busId is invalid');

//   // Matching on admin_ID stops one admin reading another's bus.
//   const bus = await Bus.findOne({ _id: busId, admin_ID: getAdminId(req) }).lean();
//   console.log(bus)
//   if (!bus) throw new ApiError(404, 'BUS_NOT_FOUND', 'Bus not found');

//   const day = seats.parseJourneyDate(journeyDate);
//   await seats.getOrCreateInventory(bus, day);
//   await flow.releaseExpiredLocks({ busId: bus._id, journeyDate: day })
//     .catch((e) => console.error('lock cleanup failed', e.message));

//   const inventory = await Inventory.findOne({ busId: bus._id, journeyDate: day });
//   const rows = new Map(inventory.seats.map((s) => [s.seatNumber, s.row]));
//   const all = seats.describeSeats(inventory, bus);

//   res.json({
//     success: true,
//     available: all.filter((s) => s.status === 'AVAILABLE').length,
//     seats: all.map((s) => ({
//       seatNumber: s.seatNumber, seatType: s.seatType, deck: s.deck, row: rows.get(s.seatNumber),
//       status: s.status, price: s.price, adjacentSeats: s.adjacentSeats, allowedGenders: s.allowedGenders,
//     })),
//   });
// });

exports.getSeats = handle(async (req, res) => {
  const { busId, journeyDate, source, destination } = req.query;
  if (!mongoose.isValidObjectId(busId)) throw new ApiError(400, 'VALIDATION_ERROR', 'busId is invalid');

  // Matching on admin_ID stops one admin reading another's bus.
  const bus = await Bus.findOne({ _id: busId, admin_ID: getAdminId(req) }).lean();
  if (!bus) throw new ApiError(404, 'BUS_NOT_FOUND', 'Bus not found');

  const trip = await seats.findSegment(bus._id, source, destination); // new

  const day = seats.parseJourneyDate(journeyDate);
  await seats.getOrCreateInventory(bus, day);
  await flow.releaseExpiredLocks({ busId: bus._id, journeyDate: day })
    .catch((e) => console.error('lock cleanup failed', e.message));

  const inventory = await Inventory.findOne({ busId: bus._id, journeyDate: day });
  const rows = new Map(inventory.seats.map((s) => [s.seatNumber, s.row]));
  const all = seats.describeSeats(inventory, bus, trip.fromKm, trip.toKm); // changed

  res.json({
    success: true,
    available: all.filter((s) => s.status === 'AVAILABLE').length,
    seats: all.map((s) => ({
      seatNumber: s.seatNumber, seatType: s.seatType, deck: s.deck, row: rows.get(s.seatNumber),
      status: s.status, price: s.price, adjacentSeats: s.adjacentSeats, allowedGenders: s.allowedGenders,
    })),
  });
});