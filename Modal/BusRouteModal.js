const express = require('express')
const BusRoute = require('../Schema/BusRoutesSchema')
const BusDetails = require('../Schema/BusSchema')
const router = express.Router()
const { body, validationResult } = require('express-validator')

router.post("/add-bus-route", async (req, res) => {
    try {
        const { cityfrom, cityto, buses,distance,duration } = req.body;

        const busIds = Array.isArray(buses) ? buses : [buses];
        // Check if any bus is already assigned to another route
        const assignedRoute = await BusRoute.findOne({
            buses: { $in: busIds }
        });

        if (assignedRoute) {
            return res.status(400).json({
                success: false,
                msg: "One or more buses are already assigned to another route."
            });
        }

        // Check if this route already exists
        const existingRoute = await BusRoute.findOne({
            cityfrom,
            cityto,
            distance,
            duration
        });

        if (existingRoute) {
            await BusRoute.findByIdAndUpdate(
                existingRoute._id,
                {
                    $addToSet: {
                        buses: {
                            $each: busIds
                        }
                    }
                }
            );

            return res.status(200).json({
                success: true,
                msg: "Bus added to existing route."
            });
        }

        // Create a new route
        await BusRoute.create({
            cityfrom,
            cityto,
            buses: busIds,
            distance,
            duration
        });

        res.status(201).json({
            success: true,
            msg: "New route created."
        });

    } catch (error) {
        console.error(error);
        res.status(500).json({
            success: false,
            msg: "Some error occurred."
        });
    }
});

router.get('/fetch-bus-route', async (req, res) => {
    let success = false
    try {
        const { cityfrom, cityto } = req.query
        console.log(cityfrom, cityto)
        let busroute = await BusRoute.aggregate([
            {
                $match: {
                    cityfrom: cityfrom,
                    cityto: cityto
                }
            },
            {
                $lookup: {
                    from: "busschemas", // collection name
                    localField: "buses",
                    foreignField: "_id",
                    as: "busDetails"
                }
            }
        ])
        if (!busroute) {
            return res.status(404).json({ success, msg: "No Bus available between these two selected routes" })
        }
        success = true
        console.log(busroute)
        res.status(200).json({ success, busroute, msg: "These are the bus for the selected routes" })

    } catch (error) {
        console.log(error)
        return res.status(404).json({ success, msg: "Wrong selection" })
    }
})

router.patch('/update-bus-route/:id', async (req, res) => {
    let success = false
    try {
        const { id } = req.params
        let busRoute = await BusRoute.findById(id)
        if (!busRoute) {
            console.log()
            return res.status(404).json({ success, msg: "No Bus available" })
        }
        busRoute=await BusRoute.findByIdAndUpdate(id, req.body, {
            new: true,
            runValidators: true
        })
        res.json({
            success: true,
            bus: busRoute
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
})

module.exports = router