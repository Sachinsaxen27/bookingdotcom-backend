
const express = require("express");
const crypto = require("crypto");
const Razorpay = require("razorpay");

const Booking = require("../Schema/BookingSchema");
const Payment = require("../Schema/PaymentSchema");

const router = express.Router();

const razorpay = new Razorpay({
  key_id: process.env.RAZORPAY_KEY_ID,
  key_secret: process.env.RAZORPAY_KEY_SECRET,
});

// router.post("/order", async (req, res) => {
//   try {
//     console.log("Booking model:", Booking);
//     console.log("Booking findById:", typeof Booking.findById);
//     const { bookingId } = req.body;

//     // Find booking
//     const booking = await Booking.findById(bookingId);

//     if (!booking) {
//       return res.status(404).json({
//         success: false,
//         message: "Booking not found",
//       });
//     }

//     // Check booking status
//     if (booking.bookingStatus !== "PENDING") {
//       return res.status(400).json({
//         success: false,
//         message: "Booking is not available for payment",
//       });
//     }

//     // Get passenger count
//     const passengerCount = booking.passengers.length;

//     // Get total amount from database
//     const totalAmount = Number(booking.totalAmount);

//     if (
//       passengerCount < 1 ||
//       !Number.isFinite(totalAmount) ||
//       totalAmount <= 0
//     ) {
//       return res.status(400).json({
//         success: false,
//         message: "Invalid passenger count or amount",
//       });
//     }

//     // Create Razorpay order
//     const order = await razorpay.orders.create({
//       amount: Math.round(totalAmount * 100),
//       currency: "INR",
//       receipt: String(booking._id),
//       notes: {
//         bookingId: String(booking._id),
//         transportType: booking.transportType,
//         passengerCount: String(passengerCount),
//       },
//     });

//     // Save payment record
//     const payment = await Payment.create({
//       bookingId: booking._id,
//       userId: booking.userId,
//       amount: totalAmount,
//       currency: "INR",
//       razorpayOrderId: order.id,
//       paymentStatus: "PENDING",
//     });

//     // Link payment with booking
//     booking.paymentId = payment._id;
//     await booking.save();

//     return res.status(201).json({
//       success: true,
//       message: "Payment order created",
//       orderId: order.id,
//       amount: order.amount,
//       currency: order.currency,
//       passengerCount,
//       transportType: booking.transportType,
//       key: process.env.RAZORPAY_KEY_ID,
//     });

//   } catch (error) {
//     console.error("Razorpay Order Error:", error.message);

//     return res.status(500).json({
//       success: false,
//       message: error.message || "Could not create payment order",
//     });
//   }
// });


// ======================================
// VERIFY RAZORPAY PAYMENT
// ======================================
router.post("/order", async (req, res) => {
  try {
    // 1. Create booking
    const booking = await Booking.create({
      ...req.body,
      bookingStatus: "PENDING",
      paymentStatus: "PENDING",
    });

    // 2. Calculate amount in paise
    const amount = Math.round(
      booking.pricing.totalAmount * 100
    );

    // 3. Create Razorpay order
    const order = await razorpay.orders.create({
      amount,
      currency: booking.pricing.currency,
      receipt: booking._id.toString(),
    });

    // 4. Create payment record
    const payment = await Payment.create({
      bookingId: booking._id,
      userId: booking.userId,
      razorpayOrderId: order.id,
      amount: booking.pricing.totalAmount,
      currency: booking.pricing.currency,
      paymentStatus: "PENDING",
    });

    // 5. Link payment with booking
    booking.paymentId = payment._id;
    await booking.save();

    res.status(201).json({
      success: true,
      bookingId: booking._id,
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      razorpayKey: process.env.RAZORPAY_KEY_ID,
    });

  } catch (error) {
    console.error("Order Error:", error);
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
});
router.post("/verify", async (req, res) => {
  try {
    const {
      razorpay_order_id: orderId,
      razorpay_payment_id: paymentId,
      razorpay_signature: signature,
    } = req.body;

    if (!orderId || !paymentId || !signature) {
      return res.status(400).json({
        success: false,
        message: "Payment verification details are missing",
      });
    }

    // Find payment record
    const paymentRecord = await Payment.findOne({
      razorpayOrderId: orderId,
    });

    if (!paymentRecord) {
      return res.status(404).json({
        success: false,
        message: "Payment record not found",
      });
    }

    // Find associated booking
    const booking = await Booking.findById(
      paymentRecord.bookingId
    );

    if (!booking) {
      return res.status(404).json({
        success: false,
        message: "Booking not found",
      });
    }

    // Verify Razorpay signature
    const expectedSignature = crypto
      .createHmac(
        "sha256",
        process.env.RAZORPAY_KEY_SECRET
      )
      .update(`${orderId}|${paymentId}`)
      .digest("hex");

    const validSignature =
      signature.length === expectedSignature.length &&
      crypto.timingSafeEqual(
        Buffer.from(signature),
        Buffer.from(expectedSignature)
      );

    if (!validSignature) {
      return res.status(400).json({
        success: false,
        message: "Invalid payment signature",
      });
    }

    // Verify payment directly with Razorpay
    // const razorpayPayment =
    //   await razorpay.payments.fetch(paymentId);
    let razorpayPayment = await razorpay.payments.fetch(paymentId);

    if (razorpayPayment.status === "authorized") {
      razorpayPayment = await razorpay.payments.capture(
        paymentId,
        razorpayPayment.amount,
        razorpayPayment.currency
      );
    }

    const expectedAmount = Math.round(
      Number(paymentRecord.amount) * 100
    );

    // console.log({
    //   status: razorpayPayment.status,
    //   rzpAmount: razorpayPayment.amount,
    //   expectedAmount,
    //   rzpOrder: razorpayPayment.order_id,
    //   orderId,
    // });
    if (
      razorpayPayment.order_id !== orderId ||
      razorpayPayment.status !== "captured" ||
      razorpayPayment.amount !== expectedAmount ||
      razorpayPayment.currency !== paymentRecord.currency
    ) {

      return res.status(400).json({
        success: false,
        message: "Payment not captured or amount mismatch",
      });
    }

    // Prevent duplicate confirmation
    if (paymentRecord.paymentStatus === "SUCCESS") {
      return res.json({
        success: true,
        message: "Payment already verified",
      });
    }

    // Update Payment schema
    paymentRecord.transactionId = paymentId;
    const methods = { upi: "UPI", card: "CARD", netbanking: "NET_BANKING", wallet: "WALLET" };
    paymentRecord.paymentMethod = methods[razorpayPayment.method] || "OTHER";
    paymentRecord.paymentStatus = "SUCCESS";
    paymentRecord.paidAt = new Date();

    await paymentRecord.save();

    // Update Booking schema
    booking.paymentStatus = "SUCCESS";
    booking.bookingStatus = "CONFIRMED";

    await booking.save();

    return res.status(200).json({
      success: true,
      message: "Payment successful. Booking confirmed!",
      bookingId: booking.bookingId,
      transportType: booking.transportType,
    });

  } catch (error) {
    console.error("Payment Verification Error:", error);

    return res.status(500).json({
      success: false,
      message: "Payment verification failed",
    });
  }
});


router.get("/booking/:id", async (req, res) => {
  try {
    let user = await Booking.find({ userId: req.params.id }).select("-razorpayOrderId -__v -_id");
    if (!user) {
      return res.status(404).json({
        success: false,
        msg: "Booking not found",
      });
    }
    // console.log(user)
    res.json(user)
  } catch (error) {
    console.error("Error fetching booking:", error);
    return res.status(500).json({
      success: false,
      msg: "Internal server error",
    });
  }
});

module.exports = router
