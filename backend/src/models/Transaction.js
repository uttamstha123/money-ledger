const mongoose = require('mongoose');
const { VALID_STATUSES } = require('../utils/validators');

const transactionSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    person: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Person',
      required: [true, 'Person reference is required'],
      index: true,
    },
    amount: {
      type: Number,
      required: [true, 'Amount is required'],
      min: [0.01, 'Amount must be greater than 0'],
    },
    remark: {
      type: String,
      trim: true,
      default: '',
      maxlength: [300, 'Remark cannot exceed 300 characters'],
    },
    status: {
      type: String,
      required: [true, 'Status is required'],
      enum: {
        values: VALID_STATUSES,
        message: 'Status must be Borrow, Paid, To Be Received, or Received',
      },
      index: true,
    },
    date: {
      type: Date,
      required: [true, 'Date is required'],
      default: Date.now,
      index: true,
    },
    // Separate settlement date stored on Paid / Received settlement entries
    settlementDate: {
      type: Date,
      default: null,
    },
    // Links a Paid entry to a Borrow entry, or a Received entry to a To Be Received entry
    parentTransaction: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Transaction',
      default: null,
      index: true,
    },
    // Optional compressed receipt/screenshot image data URL
    screenshot: {
      type: String,
      default: '',
    },
  },
  {
    timestamps: true,
  }
);

transactionSchema.index({ user: 1, date: -1, createdAt: -1 });
transactionSchema.index({ user: 1, person: 1, date: -1 });

module.exports = mongoose.model('Transaction', transactionSchema);
