const express = require('express')
const User = require('../Schema/UserProfileSchema')
const router = express.Router()
const bcrypt = require("bcrypt")
const mongoose=require('mongoose')
const jwt = require("jsonwebtoken")
const UserProfileMiddleware = require('../Middleware/UserProfileMiddleware')
// const fetchuser = require('../middleware/fetchuser')
const { body, validationResult } = require('express-validator')
const FIELDS = [
    'name', 'mobileno', 'passengerAge', 'email', 'isWhatsapp', 'whatsappno',
    'passengerGender', 'passenger_house_number', 'passenger_area',
    'passenger_city', 'passenger_state', 'passenger_postal_code'
]

// ROUTE 1 FOR USER CREATION
router.post('/user-signup', [
    body('name')
        .trim()
        .isLength({ min: 3, max: 25 })
        .withMessage('Name must be between 3 and 25 characters'),

    body('username')
        .trim()
        .isLength({ min: 6 })
        .withMessage('Username must be at least 6 characters'),

    body('email')
        .trim()
        .isEmail()
        .withMessage('Enter a valid email address'),

    body('password')
        .isLength({ min: 6 })
        .withMessage('Password must be at least 6 characters'),

    body('mobile')
        .trim()
        .matches(/^\+[1-9]\d{9,14}$/)
        .withMessage('Enter a valid international mobile number'),
], async (req, res) => {
    let success = false
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        //  .log(errors)
        return res.status(400).json({ success, errors: errors.array() });
    }
    try {
        // console.log(req.body)
        let user = await User.findOne({ mobile: req.body.mobile })
        if (user) {
            return res.status(400).json({ success, msg: "Mobile number already exist" });
        }
        user = await User.findOne({ email: req.body.email })
        if (user) {
            return res.status(400).json({ success, msg: "Email number already exist" });
        }
        user = await User.findOne({ username: req.body.username })
        if (user) {
            return res.status(400).json({ success, msg: "Username number already exist" });
        }
        const salt = await bcrypt.genSalt(10)
        const secpass = await bcrypt.hash(req.body.password, salt)
        user = await User.create({
            name: req.body.name,
            secert_code: req.body.secert_code,
            password: secpass,
            email: req.body.email,
            mobile: req.body.mobile,
            user_dob: req.body.user_dob,
            address: req.body.address,
            username: req.body.username
        })
        const data = {
            user: {
                id: user.id
            }
        }
        const jwt_Sign = process.env.SECRET_SIGN
        const jwttoken = jwt.sign(data, jwt_Sign)
        success = true
        res.status(200).json({ success, jwttoken, msg: "Your account is successfully created" })
    } catch (error) {
        res.status(500).send(error, "Some Error Occurred")
    }

})
// ROUTER 2 FOR USER LOGIN
router.post("/user-login", async (req, res) => {
    // For Checking the error or not in your send data
    const errors = validationResult(req);
    if (!errors.isEmpty()) { return res.status(400).json({ errors: errors.array() }); }
    // Defactoring the password or email from the database as password or email
    const { password, email, secert_code, username } = req.body
    let success = false
    try {
        // finding the email
        let user
        if (email) {
            user = await User.findOne({ email });
            if (!user) {
                return res.status(400).json({
                    success: false,
                    error: "Incorrect information",
                });
            }
        } else {
            user = await User.findOne({ username })
            if (!user) {
                return res.status(400).json({
                    success: false,
                    error: "Incorrect information",
                });
            }
        }

        // Login using secret code
        if (secert_code) {
            // console.log(user?.secert_code)
            if (user.secert_code !== Number(secert_code)) {
                return res.status(400).json({
                    success: false,
                    error: "Incorrect information",
                });
            }
        }
        // Login using password
        else {
            const passwordCompare = await bcrypt.compare(password, user.password);

            if (!passwordCompare) {
                return res.status(400).json({
                    success: false,
                    error: "Incorrect information",
                });
            }
        }
        const payload = {
            user: {
                id: user.id
            }
        }
        const jwt_Sign = process.env.SECRET_SIGN
        const auth_token = jwt.sign(payload, jwt_Sign)
        return res.status(200).json({ success: true, auth_token, msg: "Login successfull" })
    } catch (error) {
        console.log(error)
        res.status(500).json(error)
    }
})

// ROUTER 3 GET USER DATA
router.get('/fetch-user-info', UserProfileMiddleware, async (req, res) => {
    try {
        const userId = req.user;
        const user = await User.findById(userId).select('-password -secert_code -__v')
        // console.log(user)
        res.json(user)
    } catch (error) {
        res.status(500).send("Some Error Occurred")
    }

})
router.put('/update-profile', UserProfileMiddleware, async (req, res) => {
    try {
        const updates = {}
        for (const key of ['name', 'email', 'mobile', 'user_dob', 'gender', 'city']) {
            const value = req.body[key]
            if (typeof value === 'string' && value.trim()) updates[key] = value.trim()
        }

        if (!Object.keys(updates).length) {
            return res.status(400).json({ message: 'Nothing to update' })
        }
        if (updates.name && (updates.name.length < 3 || updates.name.length > 25)) {
            return res.status(400).json({ message: 'Name must be 3 to 25 characters' })
        }
        if (updates.email && !/^\S+@\S+\.\S+$/.test(updates.email)) {
            return res.status(400).json({ message: 'Enter a valid email' })
        }
        if (updates.mobile && !/^\+[1-9]\d{9,14}$/.test(updates.mobile)) {
            return res.status(400).json({ message: 'Enter the mobile number with country code, e.g. +919876543210' })
        }

        // email and mobile must not belong to another account
        for (const key of ['email', 'mobile']) {
            if (updates[key] && await User.exists({ [key]: updates[key], _id: { $ne: req.user } })) {
                return res.status(409).json({ message: `This ${key} is already in use` })
            }
        }

        const user = await User.findByIdAndUpdate(
            req.user,
            { $set: updates },
            { returnDocument: 'after', runValidators: true }
        ).select('-password -secert_code -__v')

        if (!user) return res.status(404).json({ message: 'User not found' })
        res.json(user)
    } catch (error) {
        console.error(error)
        if (error.code === 11000) return res.status(409).json({ message: 'This email is already in use' })
        res.status(500).json({ message: 'Server error' })
    }
})

// ROUTE 4 SHOW USERLIST
router.post('/add-passenger', UserProfileMiddleware, async (req, res) => {
    try {
        // copy only schema fields, skipping empty ones
        const passenger = {}
        for (const key of FIELDS) {
            const value = req.body[key]
            if (value !== undefined && value !== '') passenger[key] = value
        }

        const age = Number(passenger.passengerAge)
        if (!passenger.name?.trim() || !passenger.passengerGender || !(age >= 0 && age <= 120)) {
            return res.status(400).json({ message: 'Name, gender and a valid age are required' })
        }

        const user = await User.findByIdAndUpdate(
            req.user,
            { $push: { passengers: passenger } },
            { new: true, runValidators: true }
        ).select('passengers')

        if (!user) return res.status(404).json({ message: 'User not found' })
        res.status(201).json(user.passengers.at(-1))
    } catch (error) {
        const status = ['ValidationError', 'CastError'].includes(error.name) ? 400 : 500
        console.log(error.message)
        res.status(status).json({ message: status === 400 ? 'Invalid passenger details' : 'Server error' })
    }
})

router.get('/passengers', UserProfileMiddleware, async (req, res) => {
    try {
        console.log('enter')
        const user = await User.findById(req.user).select('passengers')
        if (!user) return res.status(404).json({ message: 'User not found' })
        res.json(user.passengers)
    } catch(err) {
        console.log(err.message)
        res.status(500).json({ message: 'Server error' })
    }
})
router.put('/update-passenger/:id', UserProfileMiddleware, async (req, res) => {
    const { id } = req.params
    if (!mongoose.isValidObjectId(id)) {
        return res.status(400).json({ message: 'Invalid passenger id' })
    }

    const { name, passengerAge, passengerGender } = req.body
    const age = Number(passengerAge)
    if (!String(name || '').trim() || !passengerGender || passengerAge === '' || !(age >= 0 && age <= 120)) {
        return res.status(400).json({ message: 'Name, gender and a valid age are required' })
    }

    const updates = {}
    for (const key of FIELDS) {
        if (req.body[key] !== undefined) updates[`passengers.$.${key}`] = req.body[key]
    }

    try {
        const user = await User.findOneAndUpdate(
            { _id: req.user, 'passengers._id': id },
            { $set: updates },
            { returnDocument: 'after', runValidators: true }
        ).select('passengers')

        if (!user) return res.status(404).json({ message: 'Passenger not found' })
        res.json(user.passengers.id(id))
    } catch (error) {
        const status = ['ValidationError', 'CastError'].includes(error.name) ? 400 : 500
        res.status(status).json({ message: status === 400 ? 'Invalid passenger details' : 'Server error' })
    }
})
router.delete('/remove-passenger/:id', UserProfileMiddleware, async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(400).json({ message: 'Invalid passenger id' })
    }
    try {
        await User.updateOne({ _id: req.user }, { $pull: { passengers: { _id: req.params.id } } })
        res.json({ success: true })
    } catch {
        res.status(500).json({ message: 'Server error' })
    }
})


router.get('/showuser', async (req, res) => {
    const result = await User.find({}, { name: 1, mobile: 1, email: 1, address: 1 }).select('-_id')
    res.json(result)

})

// router.patch('/updateuser/passenger/:id', async (req, res) => {
//     try {
//         const passengerValue = {
//             name: req.body.name,
//             mobileno: req.body.mobileno,
//             passengerAge: req.body.passengerAge,
//             email: req.body.email,
//             isWhatsapp: req.body.isWhatsapp,
//             whatsappno: req.body.whatsappno,
//             passengerGender: req.body.passengerGender,
//             passenger_house_number:req.body.passenger_house_number,
//             passenger_area: req.body.passenger_area,
//             passenger_city: req.body.passenger_city,
//             passenger_state: req.body.passenger_state,
//             passenger_postal_code: req.body.passenger_postal_code,
//         }
//         let user = await User.findById(req.params.id)

//         if (!user) {
//             return res.status(404).json({
//                 success: false,
//                 msg: "User not found"
//             });
//         }

//         const passengerExists = user.passengers.some(
//             passenger =>
//                 passenger.mobileno === passengerValue.mobileno
//         );

//         if (passengerExists) {
//             return res.status(400).json({
//                 success: false,
//                 msg: "Passenger already exists"
//             });
//         }

//         user.passengers.push(passengerValue);

//         await user.save();

//         user = await User.findById(req.params.id)
//             .select('-password -__v');

//         return res.status(200).json({
//             success: true,
//             msg: "Passenger added successfully",
//             user
//         });

//     } catch (error) {
//         console.log(error);
//         return res.status(500).json({
//             success: false,
//             message: 'Server error'
//         });
//     }
// })

// router.patch('/updateuseraddress/:id', async (req, res) => {
//     try {
//         const addressvalue = {
//             name: req.body.name,
//             mobileno: req.body.mobileno,
//             house_number: req.body.house_number,
//             city: req.body.city,
//             state: req.body.state,
//             landmark: req.body.landmark,
//             postal_code: req.body.pincode,
//             addresstype: req.body.addresstype,
//             area: req.body.area,
//             secondmobile: req.body.secondmobile
//         }
//         let user = await User.findById(req.params.id)
//         user.address.push(addressvalue);
//         await user.save();
//         user = await User.findById(req.params.id).select('-password -__v')
//         res.json({ user, success: true });
//     } catch (error) {
//         console.log('success', error)
//         res.status(500).json({ success: false, message: 'Server error' });
//     }
// })

// router.put('/updatepan/:id', async (req, res) => {
// try {
//     const { panNumber, panimage } = req.body
//     const newpan = {}
//     if (panNumber) { newpan.panNumber = panNumber }
//     if (panimage) { newpan.panimage = panimage }
//     let success = false
//     let user = await User.findByIdAndUpdate(req.params.id, { $set: newpan }, { new: true })
//     success = true
//     res.status(200).json(success)
// } catch (error) {
//     res.status(400).json(error)
// }
// })
module.exports = router
