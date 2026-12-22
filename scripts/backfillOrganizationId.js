require("dotenv").config({ path: ".env.development" });
const mongoose = require('mongoose');
const Booking = require('../Schema/BookingSchema');
require('../Schema/BusSchema'); // loads the 'busschema' model, change the path

(async () => {
  await mongoose.connect(process.env.CONNECT_TO_DATABASE_URL); // your connection string
  const Bus = mongoose.model('busschema');
  const bookings = await Booking.find({ organizationId: null }).select('busId').lean();
  let updated = 0, skipped = 0;
  for (const b of bookings) {
    const bus = await Bus.findById(b.busId).select('admin_ID').lean();
    if (!bus?.admin_ID) { skipped++; continue; }
    await Booking.updateOne({ _id: b._id }, { $set: { organizationId: bus.admin_ID } });
    updated++;
  }
  console.log({ updated, skipped });
  await mongoose.disconnect();
})();