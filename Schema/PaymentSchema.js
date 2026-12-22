const mongoose = require("mongoose");

const paymentSchema = new mongoose.Schema(
  {
    // unique: exactly one payment record per booking (prevents duplicate payment records)
    bookingId: { type: mongoose.Schema.Types.ObjectId, ref: "Booking", required: true, unique: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "userprofileschema", required: true },

    amount: { type: Number, required: true },          // rupees
    currency: { type: String, default: "INR" },

    razorpayOrderId: { type: String, required: true, unique: true, index: true },
    transactionId: String,                              // Razorpay payment ID

    paymentMethod: {
      type: String,
      enum: ["UPI", "CARD", "NET_BANKING", "WALLET", "OTHER"],
      default: null,
    },

    paymentStatus: {
      type: String,
      enum: ["PENDING", "SUCCESS", "FAILED", "REFUNDED"],
      default: "PENDING",
    },

    paidAt: Date,

    // NEW
    failureReason: String,
    refundId: String,
    refundAmount: Number,                               // rupees
    refundedAt: Date,
  },
  { timestamps: true }
);

module.exports = mongoose.model("Payment", paymentSchema);