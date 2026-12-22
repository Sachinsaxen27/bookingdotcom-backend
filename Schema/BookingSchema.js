const mongoose = require("mongoose");
const { Schema } = mongoose;
const bookingSchema = new Schema(
  {
    bookingId: {
      type: String,
      required: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "userprofileschema",
      required: true,
    },
    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
       ref: "admin",
      required: true,
      index: true
    },
    busId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "busschema",
      required: true,
    },
    transportType: {
      type: String,
      enum: ["BUS", "TRAIN", "FLIGHT"],
      default: "BUS",
    },

    transportId: {
      type: mongoose.Schema.Types.ObjectId,
      refPath: "transportModel",
    },

    transportModel: {
      type: String,
      enum: ["Bus", "Train", "Flight", "busschema"],
      default: "busschema",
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
      departureTime: {
        type: String,
      },
      arrivalTime: {
        type: String,
      },
      pickupPoint: { type: String, trim: true },
      dropPoint: { type: String, trim: true },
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
          required: true,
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
    cancellationId: { type: String },
    cancellationDate: { type: Date },
    refundAmount: { type: Number },
    lockExpiresAt: Date,
    failureReason: String,

    cancellation: {
      cancelledAt: Date,
      reason: String,
      refundAmount: Number,
      refundPercent: Number,
      refundStatus: { type: String, enum: ["NOT_REQUIRED", "PENDING", "PROCESSED", "FAILED"] },
      refundId: String,
    },
  },
  {
    timestamps: true,
  }
);

bookingSchema.index({ userId: 1, bookingDate: -1 });
// sparse: old documents that have no bookingId do not collide on null
bookingSchema.index({ bookingId: 1 }, { unique: true, sparse: true });
bookingSchema.index({ bookingStatus: 1, lockExpiresAt: 1 });
bookingSchema.index({ busId: 1, "journey.departureDate": 1 });
bookingSchema.index({ organizationId: 1, bookingDate: -1 });
module.exports = mongoose.model("Booking", bookingSchema);