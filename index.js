require("dotenv").config({ path: ".env.development" });
const database=require('./Database')

database()
const express=require('express')
const cors=require('cors')

const app=express()
const port=5000
app.use(cors(({ origin: 'http://localhost:5173', credentials: true })))
app.use(express.json({limit:"10mb",extended:true}))
app.use(express.urlencoded({limit:"10mb",extended:true,parameterLimit:50000}))

app.use('/api/v1/user',require('./Modal/UserProfileModal'))
app.use('/api/v1/buses',require('./Modal/BusDetails'))
app.use('/api/v1/bus-route',require('./Modal/BusRouteModal'))
app.use('/api/bookings',require('./Modal/Paymentroute'))


app.listen(port,"0.0.0.0",()=>{
    console.log(`Booking.com App is listening at http://localhost:${port}`)
})