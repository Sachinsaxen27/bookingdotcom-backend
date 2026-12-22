const mongoose = require('mongoose');
const { Schema } = mongoose;

const BusRoutesSchema = new Schema({
  admin_ID: { type: Schema.Types.ObjectId, required: true },
  routeCode: { type: String, required: true, uppercase: true, trim: true },
  from: { type: String, required: true },
  to: { type: String, required: true },
  totaldistancekm: { type: Number, required: true },
  durationMinutes: { type: Number, required: true },
  via: { type: [String], default: [] },
  stops: [
    {
      _id: false,
      seq: Number,
      name: String,
      type: { type: String }, // a field called "type" must be declared like this
      district: String,
      distanceFromStartKm: Number,
      offsetMinutes: Number,
    },
  ],
  buses: [
    {
      _id: false,
      busId: { type: Schema.Types.ObjectId, ref: 'busschema', required: true },
      departureTime: { type: String, required: true },
      arrivalTime: { type: String, required: true },
      arrivalDayOffset: { type: Number, default: 0 },
    },
  ],
});

module.exports = mongoose.model('BusRoutesSchema', BusRoutesSchema);