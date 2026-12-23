const Payment = require('../Schema/PaymentSchema');
const flow = require('../Services/bookingFlowService');
const { razorpay, hmacHex, safeEqualHex } = require('../Services/razorpayService');
const { ApiError } = require('../Utils/apiError');

exports.razorpayWebhook = async (req, res) => {
  try {
    const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
    const signature = req.headers['x-razorpay-signature'];
    if (!secret || !signature || !req.rawBody) return res.status(400).json({ success: false, message: 'Webhook not configured' });
    if (!safeEqualHex(signature, hmacHex(secret, req.rawBody))) return res.status(400).json({ success: false, message: 'Invalid signature' });

    const event = req.body.event;
    const entity = req.body.payload && req.body.payload.payment && req.body.payload.payment.entity;
    if (!entity || !entity.order_id) return res.status(200).json({ success: true, ignored: true });

    const payment = await Payment.findOne({ razorpayOrderId: entity.order_id });
    if (!payment) return res.status(200).json({ success: true, ignored: true });

    if (event === 'payment.captured' || event === 'order.paid' || event === 'payment.authorized') {
      const rzp = await flow.fetchAndCapture(entity.id);
      if (rzp.status === 'captured') await flow.confirmBooking(payment.bookingId, rzp);
    } else if (event === 'payment.failed') {
      await Payment.updateOne({ _id: payment._id, paymentStatus: 'PENDING' },
        { $set: { failureReason: String((entity.error_description || entity.error_code || 'PAYMENT_FAILED')).slice(0, 200) } });
    }
    return res.status(200).json({ success: true });
  } catch (err) {
    if (err instanceof ApiError) {            // business outcome (e.g. refunded); retrying will not change it
      console.warn('Webhook handled with outcome:', err.code);
      return res.status(200).json({ success: true, outcome: err.code });
    }
    console.error('Webhook error:', err);
    return res.status(500).json({ success: false });   // Razorpay retries on 5xx
  }
};
