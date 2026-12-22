const express = require('express')
const Bus = require('../Schema/BusSchema')
const router = express.Router()
// const fetchuser = require('../middleware/fetchuser')
const { body, validationResult } = require('express-validator')
const AdminProfileMiddleware = require('../Middleware/AdminProfileMiddleware')
const Admin = require('../Schema/AdminSchema')
const mongoose = require('mongoose')
const FIELD_MAP = {
    operator: 'operator',
    busNumber: 'busNumber',
    operatorType: 'operatorType',
    busType: 'busType',
    busAc: 'busAc',
    busTotalSeat: 'busTotalSeat',
    busSleeperSeat: 'busSleeperSeat',
    busSittingSeat: 'busSittingSeat',
    busamenities: 'busamenities',
    bussittingprice: 'bussittingprice',
    bussleeperprice: 'bussleeperprice',
    busdeparturetime: 'busdeparturetime',
    busStatus: 'busStatus',
    seatLayout: 'seatLayout',
};
router.post('/add-bus', AdminProfileMiddleware, async (req, res) => {
    let success = false
    try {
        // console.log(req.body)
        let bus = await Bus.findOne({ busNumber: req.body.busNumber })
        if (bus) {
            return res.status(400).json({ success, msg: "Bus already exist" });
        }
        bus = await Bus.create({
            operator: req.body.operator,
            busNumber: req.body.busNumber,
            operatorType: req.body.operatorType,
            busType: req.body.busType,
            busAc: req.body.busAc,
            busTotalSeat: req.body.busTotalSeat,
            busSleeperSeat: req.body.busSleeperSeat,
            busSittingSeat: req.body.busSittingSeat,
            // busavailableseat:req.body.busavailableseat,
            // busbookedseat:req.body.busbookedseat,
            busamenities: req.body.busamenities,
            bussittingprice: req.body.bussittingprice,
            bussleeperprice: req.body.bussleeperprice,
            busdeparturetime: req.body.busdeparturetime,
            busStatus: req.body.busStatus,
            admin_ID: req.user
        })
        success = true
        res.status(200).json({ success, msg: "Bus added successfully" })
    } catch (error) {
        res.status(500).send(error, "Some Error Occurred")
    }

})

router.get('/get-bus', AdminProfileMiddleware, async (req, res) => {
    const admin = req.user;
    const loginAdmin = await Admin.findById(admin)
    // console.log(loginAdmin?.OrganizationName)
    const buses = await Bus.find({ operator: loginAdmin?.OrganizationName });
    // console.log(buses)

    res.status(200).json({ data: buses, msg: "All the current available bus" });
});


router.patch('/update-bus-info/:id', AdminProfileMiddleware, async (req, res) => {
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
        const updated = await Bus.findOneAndUpdate(
            { _id: req.params.id, admin_ID: req.user },
            { $set: updates },
            { returnDocument: 'after', runValidators: true }
        );
        // console.log(updated)
        if (!updated) return res.status(404).json({ message: 'Bus not found' });

        res.json({ message: 'Bus updated', data: updated });
    } catch (err) {
        if (err.code === 11000) {
            return res.status(409).json({ message: 'Email or mobile number already exists' });
        }
        console.error(err);
        res.status(500).json({ message: 'Internal server error' });
    }
});


router.delete('/delete-bus-info/:id', AdminProfileMiddleware, async (req, res) => {
    try {
        const busId = req.params.id;
        const adminId = req.user;
        // console.log("Bus ID:", busId);
        // console.log("Admin ID from token:", adminId);
        const deleteduser = await Bus.findOneAndDelete({
            _id: busId,
            admin_ID: adminId
        });

        if (!deleteduser) {
            return res.status(404).json({
                success: false,
                message: 'Bus not found or does not belong to your account'
            });
        }

        return res.status(200).json({
            success: true,
            message: 'Bus successfully deleted'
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