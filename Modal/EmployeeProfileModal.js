const express = require('express')
const Employee = require('../Schema/EmployeeSchema')
const router = express.Router()
const bcrypt = require("bcrypt")
const mongoose = require('mongoose')
const jwt = require("jsonwebtoken")
const AdminProfileMiddleware = require('../Middleware/AdminProfileMiddleware')
const { body, validationResult } = require('express-validator')
const FIELD_MAP = {
    name: 'Employee_name',
    role: 'Employee_role',
    mobile: 'Employee_mobile',
    status: 'Employee_Status',
    email: 'Employee_Email',
    address: 'Employee_Address',
    dob: 'Employee_DOB',
    busId: 'Employee_Bus_ID',
    photo: 'Employee_Photo',
};

// ROUTE 1 FOR USER CREATION
router.post('/employee-signup', AdminProfileMiddleware, async (req, res) => {
    let success = false
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        // console.log(errors)
        return res.status(400).json({ success, errors: errors.array() });
    }
    try {
        const { name, role, mobile, status, email, address, id, photo, dob, busId } = req.body
        // console.log(req.body)
        let employee = await Employee.findOne({ Employee_mobile: mobile })
        if (employee) {
            // console.log("employee mobile")
            return res.status(400).json({ success, msg: "Employee already exist with this mobile number" });
        }
        employee = await Employee.findOne({ Employee_Email: email })
        if (employee) {
            // console.log("employee email")
            return res.status(400).json({ success, msg: "Employee already exist with this email" });
        }
        employee = await Employee.create({
            Employee_name: name,
            Employee_role: role,
            Employee_mobile: mobile,
            Employee_Status: status,
            Employee_Email: email,
            Employee_Address: address,
            Employee_ID: id,
            Employee_Photo: photo,
            Employee_DOB: dob,
            Employee_Bus_ID: busId,
            admin_ID: req.user
        })
        success = true
        res.status(200).json({ success, msg: "Employee account is successfully created" })
    } catch (error) {
        console.log(error.message)
        res.status(500).send(error, "Some Error Occurred")
    }

})
// ROUTER 2 FOR USER LOGIN
// router.post("/admin-login", async (req, res) => {
//     // For Checking the error or not in your send data
//     const errors = validationResult(req);
//     if (!errors.isEmpty()) { return res.status(400).json({ errors: errors.array() }); }
//     // Defactoring the password or email from the database as password or email
//     const { password, email, secret_code, username } = req.body
//     let success = false
//     try {
//         // finding the email
//         let admin
//         if (email) {
//             admin = await Admin.findOne({ email });
//             if (!admin) {
//                 console.log(admin, 'found email')
//                 return res.status(400).json({
//                     success: false,
//                     error: "Incorrect information",
//                 });
//             }
//         } else {
//             admin = await Admin.findOne({ username })
//             if (!admin) {
//                 console.log(admin, 'found username')
//                 return res.status(400).json({
//                     success: false,
//                     error: "Incorrect information",
//                 });
//             }
//         }

//         // Login using secret code
//         if (secret_code) {
//             console.log(admin)
//             if (admin.secret_code !== Number(secret_code)) {
//                 console.log(admin?.secret_code, 'found secert code')
//                 return res.status(400).json({
//                     success: false,
//                     error: "Incorrect information",
//                 });
//             }
//         }
//         // Login using password
//         else {
//             const passwordCompare = await bcrypt.compare(password, admin.password);

//             if (!passwordCompare) {
//                 console.log('found password')
//                 return res.status(400).json({
//                     success: false,
//                     error: "Incorrect information",
//                 });
//             }
//         }
//         const payload = {
//             admin: {
//                 id: admin.id
//             }
//         }
//         const adminTransportType=admin?.adminTransportType
//         const jwt_Sign = process.env.SECRET_SIGN
//         const auth_token = jwt.sign(payload, jwt_Sign)
//         return res.status(200).json({ success: true, auth_token, msg: "Login successfull",role:adminTransportType })
//     } catch (error) {
//         console.log(error)
//         res.status(500).json(error)
//     }
// })
// ROUTER 3 GET USER DATA
router.get('/fetch-employee-info', AdminProfileMiddleware, async (req, res) => {
    try {
        const userId = req.user;
        const user = await Employee.find({ admin_ID: userId }).select('-admin_ID  -__v')
        // console.log(user,'s')
        // console.log(user)
        res.json(user)
    } catch (error) {
        console.log(error.message)
        res.status(500).send("Some Error Occurred")
    }

})
// ROUTER 3 UPDATE EMPLOYEE DATA
router.patch('/update-employee-info/:id', AdminProfileMiddleware, async (req, res) => {
    try {
        const { id } = req.params;
        if (!mongoose.isValidObjectId(id)) {
            return res.status(400).json({ message: 'Invalid user id' });
        }

        // Copy only allowed fields that were actually sent
        const updates = {};
        for (const [key, field] of Object.entries(FIELD_MAP)) {
            if (req.body[key] !== undefined) updates[field] = req.body[key];
        }
        if (Object.keys(updates).length === 0) {
            return res.status(400).json({ message: 'No valid fields to update' });
        }
        // console.log(req.user)
        const updated = await Employee.findOneAndUpdate(
            { _id: req.params.id, admin_ID: req.user },
            { $set: updates },
            { returnDocument: 'after', runValidators: true }
        );
        // console.log(updated)
        if (!updated) return res.status(404).json({ message: 'User not found' });

        res.json({ message: 'User updated', data: updated });
    } catch (err) {
        if (err.code === 11000) {
            return res.status(409).json({ message: 'Email or mobile number already exists' });
        }
        console.error(err);
        res.status(500).json({ message: 'Internal server error' });
    }
});
// ROUTER 3 DELETE EMPLOYEE DATA
router.delete('/delete-employee-account/:id', AdminProfileMiddleware, async (req, res) => {
    try {
        const employeeid = req.params.id;
        const adminId = req.user;
        // console.log("Employee ID:", employeeid);
        // console.log("Admin ID from token:", adminId);
        const deleteduser = await Employee.findOneAndDelete({
            _id: employeeid,
            admin_ID: adminId
        });

        if (!deleteduser) {
            return res.status(404).json({
                success: false,
                message: 'Employee not found or does not belong to your account'
            });
        }

        return res.status(200).json({
            success: true,
            message: 'Employee account successfully deleted'
        });

    } catch (error) {
        console.log(error.message);

        return res.status(500).json({
            success: false,
            message: 'Internal server error'
        });
    }
});

module.exports = router