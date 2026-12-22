const mongoose = require('mongoose')

const { Schema } = mongoose

const EmployeeSchema = new Schema({
    Employee_name: { type: String, required: true },
    Employee_role: { type: String, required: true },
    Employee_mobile: { type: String, required: true },
    Employee_Status: { type: Boolean, required: true },
    Employee_Email: { 
        type: String, 
        // required: true
     },
    Employee_Address: { 
        type: String, 
        // required: true
     },
    Employee_ID: {
        type: String,
        //  required: true
    },
    Employee_Photo: { 
        type: String, 
        // required: true
     },
    Employee_DOB: { 
        type: String, 
        // required: true 
    },
    Employee_Bus_ID: {
        type: String, 
        // required: true
     },
    admin_ID: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "busschema"
    }
})
module.exports = mongoose.model('employee', EmployeeSchema)