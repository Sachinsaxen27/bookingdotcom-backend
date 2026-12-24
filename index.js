require("dotenv").config({ path: ".env.development" });
const database = require('./Database')
const mongoose = require('mongoose')
database()
const express = require('express')
const cors = require('cors')

const app = express()
const port = 5000
app.use(cors({
    origin: (origin, callback) => {

        // Allow requests without an origin
        if (!origin) return callback(null, true);

        // Allow any localhost port
        if (/^http:\/\/localhost:\d+$/.test(origin)) {
            return callback(null, true);
        }

        // Allow Vercel frontend
        if (origin === "https://bookingdotcom-frontend.vercel.app") {
            return callback(null, true);
        }

        callback(new Error(`Not allowed by CORS: ${origin}`));
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type","Auth-Token","Authorization"]
}));
app.use(express.json({ limit: "10mb", extended: true }))
app.use(express.urlencoded({ limit: "10mb", extended: true, parameterLimit: 50000 }))

app.use('/api/v1/user', require('./Modal/UserProfileModal'))
app.use('/api/v1/buses', require('./Modal/BusDetails'))
app.use('/api/v1/bus-route', require('./Modal/BusRouteModal'))
app.use('/api/v1/bookings', require('./Modal/Paymentroute'))
app.use('/api/v1/seat-booking', require('./Modal/SeatBookingRoute'))
app.use('/api/v1/admin', require('./Modal/AdminProfileModal'))
app.use('/api/v1/employee', require('./Modal/EmployeeProfileModal'))

mongoose.connection.once('open', () => {
    require('./Jobs/lockCleanupJob').start()
})
app.listen(port, "0.0.0.0", () => {
    console.log(`Booking.com App is listening at http://localhost:${port}`)
})