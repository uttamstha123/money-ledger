const mongoose = require('mongoose');

const VALID_STATUSES = ['Borrow', 'Paid', 'To Be Received', 'Received'];
const PENDING_STATUSES = ['Borrow', 'To Be Received'];
const SETTLEMENT_STATUSES = ['Paid', 'Received'];

function isValidObjectId(id) {
  return mongoose.Types.ObjectId.isValid(id);
}

function parsePositiveAmount(value) {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) {
    return null;
  }
  return Math.round(num * 100) / 100;
}

function parseValidDate(value) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  return date;
}

function isValidEmail(email) {
  if (typeof email !== 'string') return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

function validatePhone(phone) {
  if (phone === undefined || phone === null || phone === '') {
    return { valid: true, value: '' };
  }
  if (typeof phone !== 'string') {
    return { valid: false, message: 'Phone number must be a string' };
  }
  const trimmed = phone.trim();
  if (trimmed.length > 25) {
    return { valid: false, message: 'Phone number is too long (max 25 chars)' };
  }
  if (trimmed && !/^[0-9+\-\s()]{5,25}$/.test(trimmed)) {
    return { valid: false, message: 'Phone number contains invalid characters' };
  }
  return { valid: true, value: trimmed };
}

module.exports = {
  VALID_STATUSES,
  PENDING_STATUSES,
  SETTLEMENT_STATUSES,
  isValidObjectId,
  parsePositiveAmount,
  parseValidDate,
  isValidEmail,
  validatePhone,
};
