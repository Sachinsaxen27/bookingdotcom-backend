const { ApiError } = require('../Utils/apiError');

/*
 * Server-side fare calculation. Mirrors the billing page (GST, convenience fee, coupons),
 * so the amount charged is always decided here, never by the browser.
 * Keep these values in sync with the frontend constants, or better: change them only here
 * and let the frontend show expectedAmount from the AMOUNT_MISMATCH error.
 */
const GST_RATE_AC = process.env.GST_RATE_AC !== undefined ? Number(process.env.GST_RATE_AC) : 0.05;
const CONVENIENCE_FEE = process.env.CONVENIENCE_FEE !== undefined ? Number(process.env.CONVENIENCE_FEE) : 5;

// SAMPLE coupons (same as the frontend sample). Move to a database collection for real use.
const COUPONS = [
  { code: 'FIRST10', percent: 10, max: 150, min: 0 },
  { code: 'SAVE100', flat: 100, min: 999 },
];

const round2 = (n) => Math.round(n * 100) / 100;

function discountFor(coupon, fare) {
  if (!coupon || fare < coupon.min) return 0;
  return coupon.flat ? Math.min(coupon.flat, fare) : Math.min(Math.round(fare * coupon.percent) / 100, coupon.max);
}

function computeFare({ bus, baseFare, couponCode }) {
  let coupon = null;
  if (couponCode) {
    coupon = COUPONS.find((c) => c.code === String(couponCode).trim().toUpperCase());
    if (!coupon) throw new ApiError(400, 'INVALID_COUPON', 'That coupon code is not valid');
    if (baseFare < coupon.min) throw new ApiError(400, 'COUPON_NOT_APPLICABLE', `Coupon ${coupon.code} needs a fare of at least ${coupon.min}`);
  }
  const discount = discountFor(coupon, baseFare);
  const gstRate = bus.busAc ? GST_RATE_AC : 0;
  const tax = round2((baseFare - discount) * gstRate);
  const totalAmount = round2(baseFare - discount + tax + CONVENIENCE_FEE);
  return {
    baseFare, tax, convenienceFee: CONVENIENCE_FEE, discount, totalAmount,
    currency: 'INR', couponCode: coupon ? coupon.code : undefined,
  };
}

// helpers used by bookingFlowService
const findCoupon = (code) => COUPONS.find((c) => c.code === String(code || '').trim().toUpperCase()) || null;

function compute({ baseFare, busAc, coupon }) {
  const fare = round2(baseFare);
  const discount = round2(discountFor(coupon, fare));
  const tax = round2((fare - discount) * (busAc ? GST_RATE_AC : 0));
  const totalAmount = round2(fare - discount + tax + CONVENIENCE_FEE);
  return { baseFare: fare, tax, convenienceFee: CONVENIENCE_FEE, discount, totalAmount, currency: 'INR' };
}
// function compute({ baseFare, busAc, coupon }) {
//   const discount = discountFor(coupon, baseFare);
//   const tax = round2((baseFare - discount) * (busAc ? GST_RATE_AC : 0));
//   const totalAmount = round2(baseFare - discount + tax + CONVENIENCE_FEE);
//   return { baseFare, tax, convenienceFee: CONVENIENCE_FEE, discount, totalAmount, currency: 'INR' };
// }

module.exports = { computeFare, findCoupon, compute };