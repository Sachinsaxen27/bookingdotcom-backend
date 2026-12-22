const express = require('express')
const BusRoute = require('../Schema/BusRoutesSchema')
const BusDetails = require('../Schema/BusSchema')
const router = express.Router()
const mongoose=require('mongoose')
const AdminProfileMiddleware= require('../Middleware/AdminProfileMiddleware')
const { body, validationResult } = require('express-validator')

router.post('/add-bus-route', AdminProfileMiddleware, async (req, res) => {
    try {
        const { routeCode, from, to, totaldistancekm, durationMinutes, via, stops, buses } = req.body;

        if (!routeCode || !from || !to || !totaldistancekm || !durationMinutes) {
            return res.status(400).json({ success: false, message: 'Route code, cities, distance and time are required.' });
        }

        const busList = Array.isArray(buses) ? buses : [];
        const busIds = busList.map((b) => b.busId);

        if (busIds.length) {
            // every bus must belong to the logged-in admin
            const owned = await BusDetails.countDocuments({ _id: { $in: busIds }, admin_ID: req.user });
            if (owned !== new Set(busIds).size) {
                return res.status(400).json({ success: false, message: 'Invalid bus selected.' });
            }
            // a bus can be on only one route
            const taken = await BusRoute.findOne({ 'buses.busId': { $in: busIds } });
            if (taken) {
                return res.status(400).json({ success: false, message: 'One or more buses are already assigned to another route.' });
            }
        }

        const duplicate = await BusRoute.findOne({ admin_ID: req.user, routeCode });
        if (duplicate) {
            return res.status(409).json({ success: false, message: 'This route code already exists.' });
        }

        const route = await BusRoute.create({
            admin_ID: req.user,
            routeCode, from, to, totaldistancekm, durationMinutes,
            via: via || [], stops: stops || [], buses: busList,
        });

        res.status(201).json({ success: true, message: 'New route created.', data: route });
    } catch (error) {
        if (error.name === 'ValidationError' || error.name === 'CastError') {
            return res.status(400).json({ success: false, message: error.message });
        }
        console.error(error);
        res.status(500).json({ success: false, message: 'Some error occurred.' });
    }
});
router.get('/fetch-bus-route', async (req, res) => {
    let success = false
    try {
        const { cityfrom, cityto, date } = req.query
        console.log(cityfrom,cityto)
        const routes = await BusRoute.find({ from: cityfrom, to: cityto }).lean()
        if (routes.length === 0) {
            return res.status(404).json({ success, msg: "No Bus available between these two selected routes" })
        }

        // collect every busId used by the matched routes
        const ids = routes.flatMap(r => r.buses.map(b => b.busId))

        // Mongoose casts the ids to ObjectId here
        const busDocs = await BusDetails.find({ _id: { $in: ids } }).select('-__v -busdeparturetime').lean()
        const busMap = new Map(busDocs.map(b => [String(b._id), b]))

        const busroute = routes.map(r => ({
            ...r,
            buses: r.buses
                .filter(b => busMap.has(String(b.busId)))
                .map(b => ({ ...b, ...busMap.get(String(b.busId)) }))   // departureTime/arrivalTime stay from the route
        }))

        success = true
        res.status(200).json({ success, busroute, msg: "These are the bus for the selected routes" })
    } catch (error) {
        console.log(error)
        return res.status(404).json({ success, msg: "Wrong selection" })
    }
})
router.get('/admin-bus-route', AdminProfileMiddleware, async (req, res) => {
    try {
        const userId = req.user;
        const user = await BusRoute.find({ admin_ID: userId }).select('-admin_ID  -__v')
        res.json(user)
    } catch (error) {
        console.log(error.message)
        res.status(500).send("Some Error Occurred")
    }

})
router.patch('/update-bus-route/:id', async (req, res) => {
    try {
        const { id } = req.params;

        // Check valid MongoDB ObjectId
        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid route ID"
            });
        }

        // Update route
        const busRoute = await BusRoute.findByIdAndUpdate(
            id,
            { $set: req.body },
            {
                new: true,
                runValidators: true
            }
        );

        if (!busRoute) {
            return res.status(404).json({
                success: false,
                message: "Bus route not found"
            });
        }

        return res.status(200).json({
            success: true,
            message: "Bus route updated successfully",
            bus: busRoute
        });

    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message
        });
    }
});
router.delete('/delete-bus-route/:id', AdminProfileMiddleware, async (req, res) => {
    try {
        const employeeid = req.params.id;
        const adminId = req.user;
        const deleteduser = await BusRoute.findOneAndDelete({
            _id: employeeid,
            admin_ID: adminId
        });

        if (!deleteduser) {
            return res.status(404).json({
                success: false,
                message: 'Bus route not found '
            });
        }

        return res.status(200).json({
            success: true,
            message: 'Bus route successfully deleted'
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