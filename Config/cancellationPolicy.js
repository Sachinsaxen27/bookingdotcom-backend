// Refund % applies to baseFare (convenience fee is non-refundable).
// Tiers are checked from the top: first tier whose minHours <= hours-before-departure wins.
module.exports = {
  tiers: [
    { minHours: 24, refundPercent: 90 },
    { minHours: 12, refundPercent: 50 },
    { minHours: 4, refundPercent: 25 },
  ],
  refundPercentFor(hoursBeforeDeparture) {
    const tier = this.tiers.find((t) => hoursBeforeDeparture >= t.minHours);
    return tier ? tier.refundPercent : 0;
  },
};
