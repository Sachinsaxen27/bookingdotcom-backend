const mongoose = require('mongoose')
const { Schema } = mongoose

const BusSchema = new Schema({
    operator: {
        type: String,
        required: true
    },
    busNumber: {
        type: String,
        required: true,
        unique: true
    },
    operatorType: {
        type: String,
        required: true
    },
    busType: {
        type: String,
        required: true
    },
    busAc: {
        type: Boolean,
        required: true
    },
    busTotalSeat: {
        type: Number,
        required: true
    },
    busSleeperSeat: {
        type: Number,
    },
    busSittingSeat: {
        type: Number,
    },
    // busavailableseat:{
    //     type:Number
    // },
    // busbookedseat:{
    //     type:Number
    // },
    busamenities: {
        type: [String],
        required: true
    },
    bussittingprice: {
        type: Number,
        // required:true
    },
    bussleeperprice: {
        type: Number,
        // required:true
    },
    busdeparturetime: {
        type: String,
        required: true
    },
    busStatus:{type:Boolean},
    seatLayout: {
        sleeperPattern: { type: String, default: '2+1' },   // berths per row: left+right of the aisle
        sleeperDecks: { type: Number, enum: [1, 2], default: 2 },
        customAdjacency: { type: [[String]], default: [] }  // e.g. [["S1","S2"],["S4","S5"]]
    },
    admin_ID: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Admin',
    required: true
}
})

module.exports = mongoose.model('busschema', BusSchema)