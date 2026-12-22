const mongoose = require('mongoose')

const { Schema } = mongoose

const OrganizationSchema = new Schema({
    OrganizationContact: { type: Number },
    Organization_Office_Address: { type: String},
    Office_area: { type: String, required: true },
    Office_city: { type: String, required: true },
    Office_state: { type: String, required: true },
    postal_code: { type: Number, required: true },
    addresstype: { type: String }
})
const OfficeLocalAddressSchema = new Schema({
    OrganizationContact: { type: Number },
    Organization_Office_Address: { type: String},
    Office_area: { type: String, required: true },
    Office_city: { type: String, required: true },
    Office_state: { type: String, required: true },
    postal_code: { type: Number, required: true },
    addresstype: { type: String }
})
const AdminProfileSchema = new Schema({
    name: {
        type: String,
        required: true
    },
    secret_code: {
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
    username: {
        type: String,
        required: true
    },
    mobile: {
        type: String,
        required: true
    },
    user_dob: {
        type: String
    },
    adminTransportType:{type:String,required:true},
    OrganizationName: { type: String,required:true },
    HeadOfficeaddress: [OrganizationSchema],
    LocalOfficeaddress: [OfficeLocalAddressSchema],
    user_image: { type: String }

})
module.exports = mongoose.model('admin', AdminProfileSchema)