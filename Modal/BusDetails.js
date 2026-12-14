const express = require('express')
const Bus = require('../Schema/BusSchema')
const router = express.Router()
// const fetchuser = require('../middleware/fetchuser')
const { body, validationResult } = require('express-validator')

router.post('/add-bus', async (req, res) => {
    let success = false
    try {
        console.log(req.body)
        let bus = await Bus.findOne({ busnumber: req.body.busnumber })
        if (bus) {
            return res.status(400).json({ success, msg: "Bus already exist" });
        }
        bus = await Bus.create({
            busname:req.body.busname,
            busnumber:req.body.busnumber,
            busoperator:req.body.busoperator,
            bustype:req.body.bustype,
            busac:req.body.busac,
            bustotalseat:req.body.bustotalseat,
            busavailableseat:req.body.busavailableseat,
            busbookedseat:req.body.busbookedseat,
            busamenities:req.body.busamenities,
            bussittingprice: req.body.bussittingprice,
            bussleeperprice: req.body.bussleeperprice,
            busdeparturetime:req.body.departuretime
        })
        success = true
        res.status(200).json({ success, msg: "Bus added successfully" })
    } catch (error) {
        res.status(500).send(error, "Some Error Occurred")
    }

})

router.get('/get-bus',async(req,res)=>{
    const buses=await Bus.find()
    res.status(200).json({buses})
})
router.get('/get-bus-id',async(req,res)=>{
    const buses=await Bus.find().select("_id")
    res.status(200).json({buses})
})
module.exports = router