const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      minlength: [2, 'Name must be at least 2 characters'],
      maxlength: [80, 'Name cannot exceed 80 characters'],
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    overdueDaysThreshold: {
      type: Number,
      default: () => Number(process.env.DEFAULT_OVERDUE_DAYS) || 30,
      min: [1, 'Overdue threshold must be at least 1 day'],
      max: [3650, 'Overdue threshold cannot exceed 3650 days'],
    },
    language: {
      type: String,
      enum: ['en', 'ne'],
      default: 'en',
    },
    // null = follow language default (off in en, on in ne); boolean = explicit user override
    useNepaliDigits: {
      type: Boolean,
      default: null,
    },
    calendarType: {
      type: String,
      enum: ['AD', 'BS'],
      default: 'AD',
    },
    avatar: {
      type: String,
      default: '',
    },
  },
  {
    timestamps: true,
  }
);

userSchema.methods.comparePassword = async function comparePassword(candidatePassword) {
  return bcrypt.compare(candidatePassword, this.passwordHash);
};

userSchema.methods.toSafeJSON = function toSafeJSON() {
  return {
    id: this._id,
    name: this.name,
    email: this.email,
    overdueDaysThreshold: this.overdueDaysThreshold,
    language: this.language || 'en',
    useNepaliDigits: this.useNepaliDigits ?? null,
    calendarType: this.calendarType || 'AD',
    avatar: this.avatar || '',
    createdAt: this.createdAt,
  };
};

module.exports = mongoose.model('User', userSchema);
