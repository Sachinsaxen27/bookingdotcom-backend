const mongoose = require('mongoose')

const { Schema } = mongoose

const BusRoutesSchema = new Schema({
    cityfrom: String,
    cityto: String,
    distance:Number,
    duration:Number,
    buses: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "busschema"
        }
    ]
})

module.exports = mongoose.model('BusRoutesSchema', BusRoutesSchema)