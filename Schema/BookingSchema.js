
const mongoose = require("mongoose");
const { Schema } = mongoose;
const bookingSchema = new Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "userprofileschema",
      required: true,
    },

    transportType: {
      type: String,
      enum: ["BUS", "TRAIN", "FLIGHT"],
      required: true,
    },

    transportId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
      refPath: "transportModel",
    },

    transportModel: {
      type: String,
      enum: ["Bus", "Train", "Flight"],
      required: true,
    },

    journey: {
      source: {
        type: String,
        required: true,
      },
      destination: {
        type: String,
        required: true,
      },
      departureDate: {
        type: Date,
        required: true,
      },
      arrivalDate: {
        type: Date,
      },
    },

    passengers: [
      {
        name: {
          type: String,
          required: true,
        },
        age: {
          type: Number,
          required: true,
        },
        gender: {
          type: String,
          enum: ["MALE", "FEMALE", "OTHER"],
        },
        seatNumber: {
          type: String,
        },
      },
    ],

    pricing: {
      baseFare: {
        type: Number,
        required: true,
      },
      tax: {
        type: Number,
        default: 0,
      },
      convenienceFee: {
        type: Number,
        default: 0,
      },
      discount: {
        type: Number,
        default: 0,
      },
      totalAmount: {
        type: Number,
        required: true,
      },
      currency: {
        type: String,
        default: "INR",
      },
    },

    paymentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Payment",
    },

    bookingStatus: {
      type: String,
      enum: [
        "PENDING",
        "CONFIRMED",
        "CANCELLED",
        "FAILED",
        "COMPLETED",
      ],
      default: "PENDING",
    },

    paymentStatus: {
      type: String,
      enum: [
        "PENDING",
        "SUCCESS",
        "FAILED",
        "REFUNDED",
      ],
      default: "PENDING",
    },

    bookingDate: {
      type: Date,
      default: Date.now,
    },

    cancellation: {
      cancelledAt: Date,
      reason: String,
      refundAmount: Number,
    },
  },
  {
    timestamps: true,
  }
);

bookingSchema.index({ userId: 1, bookingDate: -1 });
bookingSchema.index({ bookingId: 1 }, { unique: true });

module.exports = mongoose.model("Booking", bookingSchema);
