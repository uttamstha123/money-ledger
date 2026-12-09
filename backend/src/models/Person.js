const mongoose = require('mongoose');
const { normalizeName, cleanDisplayName } = require('../utils/normalizeName');

const personSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: [true, 'Person name is required'],
      trim: true,
      maxlength: [100, 'Name cannot exceed 100 characters'],
    },
    normalizedName: {
      type: String,
      required: true,
    },
    phone: {
      type: String,
      trim: true,
      default: '',
      maxlength: [25, 'Phone cannot exceed 25 characters'],
    },
    notes: {
      type: String,
      trim: true,
      default: '',
      maxlength: [300, 'Notes cannot exceed 300 characters'],
    },
  },
  {
    timestamps: true,
  }
);

// Guarantees no duplicate person for the same user regardless of case or extra spaces
personSchema.index({ user: 1, normalizedName: 1 }, { unique: true });

personSchema.pre('validate', function syncNormalizedName(next) {
  if (this.name) {
    this.name = cleanDisplayName(this.name);
    this.normalizedName = normalizeName(this.name);
  }
  next();
});

module.exports = mongoose.model('Person', personSchema);
