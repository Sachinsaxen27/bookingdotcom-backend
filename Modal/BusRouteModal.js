const express = require('express')
const BusRoute = require('../Schema/BusRoutesSchema')
const BusDetails = require('../Schema/BusSchema')
const router = express.Router()
const mongoose = require('mongoose')
const AdminProfileMiddleware = require('../Middleware/AdminProfileMiddleware')
const { body, validationResult } = require('express-validator')

const ALIASES = { delhi: 'new delhi' };
const clean = (s) => {
    const name = String(s || '').trim().toLowerCase()
    return ALIASES[name] || name
}
const exact = (s) => new RegExp(`^\\s*${s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`, 'i')

const toMinutes = (time) => {
    const [h, m] = String(time).split(':').map(Number)
    return h * 60 + m
}
const toTime = (min) => [Math.floor((min % 1440) / 60), min % 60].map((n) => String(n).padStart(2, '0')).join(':')
const shiftDate = (date, days) => {
    const d = new Date(`${date}T00:00:00Z`)
    d.setUTCDate(d.getUTCDate() + days)
    return d.toISOString().slice(0, 10)
}
const CUTOFF_MINUTES = 60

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
// Replace your existing '/fetch-bus-route' handler. Uses your BusRoute and BusDetails models.

router.get('/fetch-bus-route', async (req, res) => {
    const success = false
    try {
        const from = clean(req.query.cityfrom)
        const to = clean(req.query.cityto)
        const { date } = req.query // the day the passenger boards
        if (!from || !to || from === to || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
            return res.status(400).json({ success, msg: 'Enter two different cities and a date' })
        }

        // every route that stops at both cities
        const routes = await BusRoute.find({ 'stops.name': { $all: [exact(from), exact(to)] } }).lean()

        const matches = routes.map((route) => {
            const board = route.stops.find((s) => clean(s.name) === from)
            const drop = route.stops.find((s) => clean(s.name) === to)
            return { route, board, drop }
        }).filter(({ board, drop }) => board && drop && board.seq < drop.seq) // correct direction only

        const ids = matches.flatMap(({ route }) => route.buses.map((b) => b.busId))
        const busDocs = await BusDetails.find({ _id: { $in: ids } }).select('-__v -busdeparturetime').lean()
        const busMap = new Map(busDocs.map((b) => [String(b._id), b]))

        const earliest = Date.now() + CUTOFF_MINUTES * 60000

        const busroute = matches.map(({ route, board, drop }) => ({
            ...route,
            routeFrom: route.from,
            routeTo: route.to,
            from: board.name,
            to: drop.name,
            totaldistancekm: drop.distanceFromStartKm - board.distanceFromStartKm,
            durationMinutes: drop.offsetMinutes - board.offsetMinutes,
            via: route.stops.filter((s) => s.seq > board.seq && s.seq < drop.seq).map((s) => s.name),
            buses: route.buses
                .filter((b) => busMap.has(String(b.busId)))
                .filter((b) => {
                    // NEW: departure time at the boarding city on the selected date (IST)
                    const leaves = toTime(toMinutes(b.departureTime) + board.offsetMinutes)
                    return Date.parse(`${date}T${leaves}:00+05:30`) >= earliest
                })
                .map((b) => {
                    const start = toMinutes(b.departureTime)
                    const leaves = start + board.offsetMinutes
                    const arrives = start + drop.offsetMinutes
                    const daysAfterStart = Math.floor(leaves / 1440)
                    return {
                        ...b,
                        ...busMap.get(String(b.busId)),
                        departureTime: toTime(leaves),
                        arrivalTime: toTime(arrives),
                        arrivalDayOffset: Math.floor(arrives / 1440) - daysAfterStart,
                        boardingDate: date,
                        journeyDate: shiftDate(date, -daysAfterStart),
                    }
                }),
        })).filter((r) => r.buses.length)

        // const busroute = matches.map(({ route, board, drop }) => ({
        //     ...route, // full stops list stays
        //     routeFrom: route.from,
        //     routeTo: route.to,
        //     from: board.name,
        //     to: drop.name,
        //     totaldistancekm: drop.distanceFromStartKm - board.distanceFromStartKm, // only the part travelled
        //     durationMinutes: drop.offsetMinutes - board.offsetMinutes,
        //     via: route.stops.filter((s) => s.seq > board.seq && s.seq < drop.seq).map((s) => s.name),
        //     buses: route.buses
        //         .filter((b) => busMap.has(String(b.busId)))
        //         .map((b) => {
        //             const start = toMinutes(b.departureTime)
        //             const leaves = start + board.offsetMinutes
        //             const arrives = start + drop.offsetMinutes
        //             const daysAfterStart = Math.floor(leaves / 1440)
        //             return {
        //                 ...b,
        //                 ...busMap.get(String(b.busId)),
        //                 departureTime: toTime(leaves), // at the boarding city
        //                 arrivalTime: toTime(arrives),  // at the drop city
        //                 arrivalDayOffset: Math.floor(arrives / 1440) - daysAfterStart,
        //                 boardingDate: date,
        //                 journeyDate: shiftDate(date, -daysAfterStart), // day the bus started: use for seats and booking
        //             }
        //         }),
        // })).filter((r) => r.buses.length)

        if (!busroute.length) {
            return res.status(404).json({ success, msg: 'No bus available between these two cities' })
        }
        res.status(200).json({ success: true, busroute, msg: 'These are the buses for your search' })
    } catch (error) {
        console.log(error)
        return res.status(500).json({ success, msg: 'Could not search buses' })
    }
})
// router.get('/fetch-bus-route', async (req, res) => {
//     let success = false
//     try {
//         const { cityfrom, cityto, date } = req.query
//         console.log(cityfrom,cityto)
//         const routes = await BusRoute.find({ from: cityfrom, to: cityto }).lean()
//         if (routes.length === 0) {
//             return res.status(404).json({ success, msg: "No Bus available between these two selected routes" })
//         }

//         // collect every busId used by the matched routes
//         const ids = routes.flatMap(r => r.buses.map(b => b.busId))

//         // Mongoose casts the ids to ObjectId here
//         const busDocs = await BusDetails.find({ _id: { $in: ids } }).select('-__v -busdeparturetime').lean()
//         const busMap = new Map(busDocs.map(b => [String(b._id), b]))

//         const busroute = routes.map(r => ({
//             ...r,
//             buses: r.buses
//                 .filter(b => busMap.has(String(b.busId)))
//                 .map(b => ({ ...b, ...busMap.get(String(b.busId)) }))   // departureTime/arrivalTime stay from the route
//         }))

//         success = true
//         res.status(200).json({ success, busroute, msg: "These are the bus for the selected routes" })
//     } catch (error) {
//         console.log(error)
//         return res.status(404).json({ success, msg: "Wrong selection" })
//     }
// })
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