// const express = require('express')
// const router = express.Router()
// const UserProfileMiddleware = require('../Middleware/UserProfileMiddleware')
// const AdminKeyMiddleware = require('../Middleware/AdminKeyMiddleware')
// const AdminProfileMiddleware = require('../Middleware/AdminProfileMiddleware')
// const seat = require('../Controllers/seatController')

// const booking = require('../Controllers/bookingController')
// const webhook = require('../Controllers/webhookController')
// const adminSeat = require('../Controllers/adminSeatController')
// const asAdmin = (req, res, next) => { req.isAdminBooking = true; next(); }
// router.get('/admin/buses', AdminProfileMiddleware, adminSeat.listBuses)
// router.get('/admin/seats', AdminProfileMiddleware, adminSeat.getSeats)
// router.post('/admin/bookings', AdminProfileMiddleware,asAdmin, booking.createBooking);
// router.post('/admin/verify-payment', AdminProfileMiddleware,asAdmin, booking.verifyPayment);
// router.post('/admin/payment-failed', AdminProfileMiddleware,asAdmin, booking.paymentFailure);
// // Seat inventory
// router.post('/seats/inventory', AdminKeyMiddleware, seat.generateInventory)      // 1
// router.get('/seats', seat.getSeats)                                              // 2
// router.get('/seats/availability', seat.getAvailability)                          // 3
// router.post('/seats/lock', UserProfileMiddleware, seat.lockSeats)                // 4

// // Bookings
// router.post('/bookings', UserProfileMiddleware, booking.createBooking)           // 5
// router.post('/bookings/:bookingId/order', UserProfileMiddleware, booking.createOrder)
// router.get('/bookings-list', UserProfileMiddleware, booking.listMyBookings)           // 10
// router.get('/bookings/:bookingId', UserProfileMiddleware, booking.getBooking)    // 9
// router.post('/bookings/:bookingId/cancel', UserProfileMiddleware, booking.cancelBooking) // 11
// router.get('/admin/bookings', AdminProfileMiddleware, booking.listAdminBookings);


// // Payments
// router.post('/payments/verify', UserProfileMiddleware, booking.verifyPayment)    // 6
// router.post('/payments/failure', UserProfileMiddleware, booking.paymentFailed)   // 7
// router.post('/payments/webhook', webhook.razorpayWebhook)                        // 6 (webhook)

// // Maintenance
// router.post('/admin/release-expired-locks', AdminKeyMiddleware, booking.releaseExpired) // 8

// module.exports = router


const express = require('express')
const router = express.Router()
const UserProfileMiddleware = require('../Middleware/UserProfileMiddleware')
const AdminKeyMiddleware = require('../Middleware/AdminKeyMiddleware')
const AdminProfileMiddleware = require('../Middleware/AdminProfileMiddleware')
const seat = require('../Controllers/seatController')
const booking = require('../Controllers/bookingController')
const webhook = require('../Controllers/webhookController')
const adminSeat = require('../Controllers/adminSeatController')

const asAdmin = (req, res, next) => { req.isAdminBooking = true; next() }

// Admin
router.get('/admin/buses', AdminProfileMiddleware, adminSeat.listBuses)
router.get('/admin/seats', AdminProfileMiddleware, adminSeat.getSeats)
// router.get('/admin/bookings', AdminProfileMiddleware, booking.listAdminBookings)
router.post('/admin/book', AdminProfileMiddleware, asAdmin, booking.bookCounter);   
router.post('/admin/bookings', AdminProfileMiddleware, asAdmin, booking.createBooking)
router.post('/admin/verify-payment', AdminProfileMiddleware, asAdmin, booking.verifyPayment)
router.post('/admin/payment-failed', AdminProfileMiddleware, asAdmin, booking.paymentFailed)

// Seat inventory
router.post('/seats/inventory', AdminKeyMiddleware, seat.generateInventory)
router.get('/seats', seat.getSeats)
router.get('/seats/availability', seat.getAvailability)
router.post('/seats/lock', UserProfileMiddleware, seat.lockSeats)

// Bookings
router.post('/bookings', UserProfileMiddleware, booking.createBooking)
router.post('/bookings/:bookingId/order', UserProfileMiddleware, booking.createOrder)
router.get('/bookings-list', UserProfileMiddleware, booking.listMyBookings)
router.get('/bookings/:bookingId', UserProfileMiddleware, booking.getBooking)
router.post('/bookings/:bookingId/cancel', UserProfileMiddleware, booking.cancelBooking)

// Payments
router.post('/payments/verify', UserProfileMiddleware, booking.verifyPayment)
router.post('/payments/failure', UserProfileMiddleware, booking.paymentFailed)
router.post('/payments/webhook', webhook.razorpayWebhook)

// Maintenance
router.post('/admin/release-expired-locks', AdminKeyMiddleware, booking.releaseExpired)

module.exports = router