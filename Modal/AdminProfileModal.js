const express = require('express')
const Admin = require('../Schema/AdminSchema')
const router = express.Router()
const bcrypt = require("bcrypt")
const jwt = require("jsonwebtoken")
const Booking = require('../Schema/BookingSchema')
const AdminProfileMiddleware = require('../Middleware/AdminProfileMiddleware')
// const fetchuser = require('../middleware/fetchuser')
const { body, validationResult } = require('express-validator')
const office = require('../Controllers/OfficeController');
// ROUTE 1 FOR USER CREATION
// router.post('/admin-signup', [
//     body('name')
//         .trim()
//         .isLength({ min: 3, max: 25 })
//         .withMessage('Name must be between 3 and 25 characters'),

//     body('username')
//         .trim()
//         .isLength({ min: 6 })
//         .withMessage('Username must be at least 6 characters'),

//     body('email')
//         .trim()
//         .isEmail()
//         .withMessage('Enter a valid email address'),

//     body('password')
//         .isLength({ min: 6 })
//         .withMessage('Password must be at least 6 characters'),

//     body('mobile')
//         .trim()
//         .matches(/^\+[1-9]\d{9,14}$/)
//         .isLength({ min: 10, max: 13 })
//         .withMessage('Enter a valid international mobile number'),
//     body('OrganizationName')
//         .trim()
//         .isLength({ min: 3, max: 100 })
//         .withMessage('Organization name must be between 3 and 100 characters')
// ], async (req, res) => {
//     let success = false
//     const errors = validationResult(req);
//     if (!errors.isEmpty()) {
//         //  .log(errors)
//         console.log(errors)
//         return res.status(400).json({ success, errors: errors.array() });
//     }
//     try {
//         let admin = await Admin.findOne({ mobile: req.body.mobile })
//         if (admin) {
//             return res.status(400).json({ success, msg: "Mobile number already exist" });
//         }
//         admin = await Admin.findOne({ email: req.body.email })
//         if (admin) {
//             return res.status(400).json({ success, msg: "Email number already exist" });
//         }
//         admin = await Admin.findOne({ username: req.body.username })
//         if (admin) {
//             return res.status(400).json({ success, msg: "Username number already exist" });
//         }
//         admin = await Admin.findOne({ OrganizationName: req.body.OrganizationName })
//         if (admin) {
//             return res.status(400).json({ success, msg: "Organization already exist" });
//         }
//         const salt = await bcrypt.genSalt(10)
//         const secpass = await bcrypt.hash(req.body.password, salt)
//         admin = await Admin.create({
//             name: req.body.name,
//             password: secpass,
//             email: req.body.email,
//             mobile: req.body.mobile,
//             username: req.body.username,
//             secret_code: req.body.secret_code,
//             OrganizationName: req.body.OrganizationName,
//             adminTransportType: req.body.adminTransportType
//         })
//         const data = {
//             admin: {
//                 id: admin.id
//             }
//         }
//         const jwt_Sign = process.env.SECRET_SIGN
//         const jwttoken = jwt.sign(data, jwt_Sign)
//         success = true
//         res.status(200).json({ success, jwttoken, msg: "Your account is successfully created" })
//     } catch (error) {
//         console.log(error.message)
//         res.status(500).send(error, "Some Error Occurred")
//     }

// })
router.post('/admin-signup', [
    body('name').trim().isLength({ min: 3, max: 25 }).withMessage('Name must be between 3 and 25 characters'),
    body('username').trim().isLength({ min: 6 }).withMessage('Username must be at least 6 characters'),
    body('email').trim().isEmail().withMessage('Enter a valid email address'),
    body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters'),
    body('mobile').trim().matches(/^\+[1-9]\d{9,14}$/).withMessage('Enter a valid international mobile number'),
    body('secret_code').isInt({ min: 1 }).withMessage('Secret code must be numbers only'),
    body('user_dob').optional({ checkFalsy: true }).isISO8601().withMessage('Enter a valid date of birth'),
    body('OrganizationName').trim().isLength({ min: 3, max: 100 }).withMessage('Organization name must be between 3 and 100 characters'),
    body('adminTransportType').isIn(['bus', 'train', 'flight']).withMessage('Choose bus, train or flight'),
    body('HeadOfficeaddress.Office_area').trim().notEmpty().withMessage('Area is required'),
    body('HeadOfficeaddress.Office_city').trim().notEmpty().withMessage('City is required'),
    body('HeadOfficeaddress.Office_state').trim().notEmpty().withMessage('State is required'),
    body('HeadOfficeaddress.postal_code').isInt({ min: 1 }).withMessage('Postal code must be numbers only'),
    body('HeadOfficeaddress.OrganizationContact').optional({ checkFalsy: true }).isInt({ min: 1 }).withMessage('Contact number must be numbers only'),
    body('HeadOfficeaddress.Organization_Office_Address').optional({ checkFalsy: true }).trim().isLength({ max: 200 }).withMessage('Street address is too long'),
], async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ success: false, message: errors.array()[0].msg, errors: errors.array() });
    }
    try {
        const { name, username, email, mobile, password, OrganizationName, adminTransportType, user_dob } = req.body;

        const existing = await Admin.findOne({ $or: [{ mobile }, { email }, { username }, { OrganizationName }] }).lean();
        if (existing) {
            const what = existing.mobile === mobile ? 'Mobile number'
                : existing.email === email ? 'Email'
                    : existing.username === username ? 'Username' : 'Organization';
            return res.status(400).json({ success: false, message: `${what} already exists`, msg: `${what} already exists` });
        }

        const h = req.body.HeadOfficeaddress; // only these fields are copied
        const headOffice = {
            OrganizationContact: h.OrganizationContact ? Number(h.OrganizationContact) : undefined,
            Organization_Office_Address: h.Organization_Office_Address,
            Office_area: h.Office_area,
            Office_city: h.Office_city,
            Office_state: h.Office_state,
            postal_code: Number(h.postal_code),
            addresstype: 'HeadOffice',
        };

        const salt = await bcrypt.genSalt(10);
        const admin = await Admin.create({
            name, username, email, mobile, user_dob, OrganizationName, adminTransportType,
            password: await bcrypt.hash(password, salt),
            secret_code: Number(req.body.secret_code),
            HeadOfficeaddress: [headOffice], // one head office; local offices are added later
        });

        const jwttoken = jwt.sign({ admin: { id: admin.id } }, process.env.SECRET_SIGN);
        res.status(200).json({ success: true, jwttoken, message: 'Your account is successfully created', msg: 'Your account is successfully created' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'Some error occurred', msg: 'Some error occurred' });
    }
});
// ROUTER 2 FOR USER LOGIN
router.post("/admin-login", async (req, res) => {
    // For Checking the error or not in your send data
    const errors = validationResult(req);
    if (!errors.isEmpty()) { return res.status(400).json({ errors: errors.array() }); }
    // Defactoring the password or email from the database as password or email
    const { password, email, secret_code, username } = req.body
    let success = false
    try {
        // finding the email
        let admin
        if (email) {
            admin = await Admin.findOne({ email });
            if (!admin) {
                // console.log(admin, 'found email')
                return res.status(400).json({
                    success: false,
                    error: "Incorrect information",
                });
            }
        } else {
            admin = await Admin.findOne({ username })
            if (!admin) {
                // console.log(admin, 'found username')
                return res.status(400).json({
                    success: false,
                    error: "Incorrect information",
                });
            }
        }

        // Login using secret code
        if (secret_code) {
            // console.log(admin)
            if (admin.secret_code !== Number(secret_code)) {
                // console.log(admin?.secret_code, 'found secert code')
                return res.status(400).json({
                    success: false,
                    error: "Incorrect information",
                });
            }
        }
        // Login using password
        else {
            const passwordCompare = await bcrypt.compare(password, admin.password);

            if (!passwordCompare) {
                // console.log('found password')
                return res.status(400).json({
                    success: false,
                    error: "Incorrect information",
                });
            }
        }
        const payload = {
            admin: {
                id: admin.id
            }
        }
        const adminTransportType = admin?.adminTransportType
        const jwt_Sign = process.env.SECRET_SIGN
        const auth_token = jwt.sign(payload, jwt_Sign)
        return res.status(200).json({ success: true, auth_token, msg: "Login successfull", role: adminTransportType })
    } catch (error) {
        console.log(error)
        res.status(500).json(error)
    }
})
// ROUTER 3 GET USER DATA
router.get('/fetch-admin-info', AdminProfileMiddleware, async (req, res) => {
    try {
        const userId = req.user;
        const user = await Admin.findById(userId).select('-password -secret_code -__v')
        // console.log(user)
        res.json(user)
    } catch (error) {
        res.status(500).send("Some Error Occurred")
    }

})


//ROUTER 4 FOR FETCH ALL THE TICKET BOOKED 
router.get('/view-booked-ticket-admin', AdminProfileMiddleware, async (req, res) => {
    try {
        const adminID = req.user
        // console.log(adminID)
        const bookedTicket = await Booking.find({ organizationId: adminID }).sort({ created_at: -1 }).populate('busId', 'busNumber operator')
        // console.log(bookedTicket)
        res.status(200).json({ status: true, data: bookedTicket, msg: "Here all the booked ticket" })
    } catch (err) {
        console.log(err.message)
        res.status(500).send("Server Error")
    }
})

router.get('/office/list', AdminProfileMiddleware, office.list);
router.post('/office/add', AdminProfileMiddleware, office.add);
router.patch('/office/update/:id', AdminProfileMiddleware, office.update);
router.delete('/office/delete/:id', AdminProfileMiddleware, office.remove);

// ROUTE 4 SHOW USERLIST
router.get('/showuser', async (req, res) => {
    const result = await User.find({}, { name: 1, mobile: 1, email: 1, address: 1 }).select('-_id')
    res.json(result)

})
router.patch('/updateuser/passenger/:id', async (req, res) => {
    try {
        const passengerValue = {
            name: req.body.name,
            mobileno: req.body.mobileno,
            passengerAge: req.body.passengerAge,
            email: req.body.email,
            isWhatsapp: req.body.isWhatsapp,
            whatsappno: req.body.whatsappno,
            passengerGender: req.body.passengerGender,
            passenger_house_number: req.body.passenger_house_number,
            passenger_area: req.body.passenger_area,
            passenger_city: req.body.passenger_city,
            passenger_state: req.body.passenger_state,
            passenger_postal_code: req.body.passenger_postal_code,
        }
        let user = await User.findById(req.params.id)

        if (!user) {
            return res.status(404).json({
                success: false,
                msg: "User not found"
            });
        }

        const passengerExists = user.passengers.some(
            passenger =>
                passenger.mobileno === passengerValue.mobileno
        );

        if (passengerExists) {
            return res.status(400).json({
                success: false,
                msg: "Passenger already exists"
            });
        }

        user.passengers.push(passengerValue);

        await user.save();

        user = await User.findById(req.params.id)
            .select('-password -__v');

        return res.status(200).json({
            success: true,
            msg: "Passenger added successfully",
            user
        });

    } catch (error) {
        console.log(error);
        return res.status(500).json({
            success: false,
            message: 'Server error'
        });
    }
})
router.patch('/updateuseraddress/:id', async (req, res) => {
    try {
        const addressvalue = {
            name: req.body.name,
            mobileno: req.body.mobileno,
            house_number: req.body.house_number,
            city: req.body.city,
            state: req.body.state,
            landmark: req.body.landmark,
            postal_code: req.body.pincode,
            addresstype: req.body.addresstype,
            area: req.body.area,
            secondmobile: req.body.secondmobile
        }
        let user = await User.findById(req.params.id)
        user.address.push(addressvalue);
        await user.save();
        user = await User.findById(req.params.id).select('-password -__v')
        res.json({ user, success: true });
    } catch (error) {
        console.log('success', error)
        res.status(500).json({ success: false, message: 'Server error' });
    }
})
router.put('/updatepan/:id', async (req, res) => {
    try {
        const { panNumber, panimage } = req.body
        const newpan = {}
        if (panNumber) { newpan.panNumber = panNumber }
        if (panimage) { newpan.panimage = panimage }
        let success = false
        let user = await User.findByIdAndUpdate(req.params.id, { $set: newpan }, { new: true })
        success = true
        res.status(200).json(success)
    } catch (error) {
        res.status(400).json(error)
    }
})
module.exports = router
