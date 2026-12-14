const mongoose=require('mongoose')

const {Schema}=mongoose

const UserAddressSchema = new Schema({
    name:{type:String},
    mobileno:{type:Number},
    house_number: {type: String,required: true},
    area:{ type:String,required:true},
    city:{type:String,required:true},
    state: {type:String,required:true},
    landmark: {type:String,required:true},
    postal_code: {type:Number,required:true},
    addresstype:{type:String},
    secondmobile:{type:Number}
})
const UserProfileSchema = new Schema({
    name: {
        type: String,
        required: true
    },
    secert_code: {
        type: Number,
        require: true
    },
    password: {
        type: String,
        require: true
    },
    email: {
        type: String,
        unique: true
    },
    username:{
        type:String,
        required:true
    },
    mobile: {
        type: String,
        required: true
    },
    user_dob:{
        type:String
    },
    address:[UserAddressSchema],
    user_image:{type:String}
   
})
module.exports = mongoose.model('userprofileschema', UserProfileSchema)