const mongoose = require('mongoose')
const { Schema } = mongoose

const PassengerSnapshotSchema = new Schema({
    name: String,
    age: Number,
    gender: { type: String, enum: ['MALE', 'FEMALE', 'OTHER'] }
}, { _id: false })

const SeatSchema = new Schema({
    seatNumber: { type: String, required: true },
    seatType: { type: String, enum: ['SEATER', 'SLEEPER'], required: true },
    deck: String,
    row: Number,
    position: String,
    adjacentSeats: { type: [String], default: [] },
    status: { type: String, enum: ['AVAILABLE', 'LOCKED', 'BOOKED'], default: 'AVAILABLE' },
    gender: { type: String, enum: ['MALE', 'FEMALE', null], default: null },
    lockedUntil: { type: Date, default: null },
    lockedBy: { type: Schema.Types.ObjectId, ref: 'userprofileschema', default: null },
    bookingId: { type: Schema.Types.ObjectId, ref: 'Booking', default: null }, // booking-group identifier
    passenger: { type: PassengerSnapshotSchema, default: null }
}, { _id: false })

const BusSeatInventorySchema = new Schema({
    busId: { type: Schema.Types.ObjectId, ref: 'busschema', required: true },
    journeyDate: { type: Date, required: true },   // 00:00:00Z of the journey date
    seats: { type: [SeatSchema], default: [] }
}, {
    timestamps: true,
    optimisticConcurrency: true
})

BusSeatInventorySchema.index({ busId: 1, journeyDate: 1 }, { unique: true })
BusSeatInventorySchema.index({ 'seats.status': 1, 'seats.lockedUntil': 1 })

module.exports = mongoose.model('BusSeatInventory', BusSeatInventorySchema)