const mongoose = require('mongoose')
const { Schema } = mongoose

const BusSchema = new Schema({
    busname: {
        type: String,
        required: true
    },
    busnumber:{
        type:String,
        required:true,
        unique:true
    },
    busoperator:{
        type:String,
        required:true
    },
    bustype:{
        type:String,
        required:true
    },
    busac:{
        type:Boolean,
        required:true
    },
    bustotalseat:{
        type:Number,
        required:true
    },
    busavailableseat:{
        type:Number
    },
    busbookedseat:{
        type:Number
    },
    busamenities:{
        type:[String],
        required:true
    },
    bussittingprice:{
        type:Number,
        required:true
    },
    bussleeperprice:{
        type:Number,
        required:true
    },
    busdeparturetime:{
        type:String,
        required:true
    }
})

module.exports = mongoose.model('busschema', BusSchema)