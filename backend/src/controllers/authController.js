const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { isValidEmail } = require('../utils/validators');

function signToken(userId) {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('JWT_SECRET is not configured');
  }
  return jwt.sign({ userId }, secret, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });
}

async function register(req, res, next) {
  try {
    const { name, email, password, language } = req.body;

    if (!name || typeof name !== 'string' || name.trim().length < 2) {
      return res.status(400).json({
        success: false,
        code: 'AUTH_INVALID_NAME',
        message: 'Name is required and must be at least 2 characters.',
      });
    }

    if (!isValidEmail(email)) {
      return res.status(400).json({
        success: false,
        code: 'AUTH_INVALID_EMAIL',
        message: 'Please provide a valid email address.',
      });
    }

    if (!password || typeof password !== 'string' || password.length < 6) {
      return res.status(400).json({
        success: false,
        code: 'AUTH_WEAK_PASSWORD',
        message: 'Password must be at least 6 characters long.',
      });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const existing = await User.findOne({ email: normalizedEmail });
    if (existing) {
      return res.status(409).json({
        success: false,
        code: 'AUTH_EMAIL_EXISTS',
        message: 'An account with this email already exists.',
      });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      passwordHash,
      language: language === 'ne' ? 'ne' : 'en',
    });

    const token = signToken(user._id);
    res.status(201).json({
      success: true,
      token,
      user: user.toSafeJSON(),
    });
  } catch (error) {
    next(error);
  }
}

async function login(req, res, next) {
  try {
    const { email, password } = req.body;

    if (!isValidEmail(email) || !password) {
      return res.status(400).json({
        success: false,
        code: 'AUTH_EMAIL_PASSWORD_REQUIRED',
        message: 'Email and password are required.',
      });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const user = await User.findOne({ email: normalizedEmail }).select('+passwordHash');
    if (!user) {
      return res.status(401).json({
        success: false,
        code: 'AUTH_INVALID_CREDENTIALS',
        message: 'Invalid email or password.',
      });
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        code: 'AUTH_INVALID_CREDENTIALS',
        message: 'Invalid email or password.',
      });
    }

    const token = signToken(user._id);
    res.json({
      success: true,
      token,
      user: user.toSafeJSON(),
    });
  } catch (error) {
    next(error);
  }
}

async function getMe(req, res) {
  res.json({
    success: true,
    user: req.user.toSafeJSON(),
  });
}

async function updateSettings(req, res, next) {
  try {
    const { name, overdueDaysThreshold, language, useNepaliDigits, calendarType, avatar } = req.body;

    if (name !== undefined) {
      if (typeof name !== 'string' || name.trim().length < 2) {
        return res.status(400).json({
          success: false,
          code: 'AUTH_INVALID_NAME',
          message: 'Name must be at least 2 characters.',
        });
      }
      req.user.name = name.trim();
    }

    if (overdueDaysThreshold !== undefined) {
      const days = Number(overdueDaysThreshold);
      if (!Number.isInteger(days) || days < 1 || days > 3650) {
        return res.status(400).json({
          success: false,
          code: 'AUTH_INVALID_OVERDUE_DAYS',
          message: 'Overdue days threshold must be a whole number between 1 and 3650.',
        });
      }
      req.user.overdueDaysThreshold = days;
    }

    if (language !== undefined) {
      if (language !== 'en' && language !== 'ne') {
        return res.status(400).json({
          success: false,
          code: 'AUTH_INVALID_LANGUAGE',
          message: 'Language must be "en" or "ne".',
        });
      }
      req.user.language = language;
    }

    if (useNepaliDigits !== undefined) {
      if (useNepaliDigits !== null && typeof useNepaliDigits !== 'boolean') {
        return res.status(400).json({
          success: false,
          code: 'AUTH_INVALID_DIGITS_PREF',
          message: 'useNepaliDigits must be a boolean or null.',
        });
      }
      req.user.useNepaliDigits = useNepaliDigits;
    }

    if (calendarType !== undefined) {
      if (calendarType !== 'AD' && calendarType !== 'BS') {
        return res.status(400).json({
          success: false,
          code: 'AUTH_INVALID_CALENDAR',
          message: 'calendarType must be "AD" or "BS".',
        });
      }
      req.user.calendarType = calendarType;
    }

    if (avatar !== undefined) {
      if (avatar === '' || avatar === null) {
        req.user.avatar = '';
      } else if (
        typeof avatar !== 'string' ||
        !/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(avatar) ||
        avatar.length > 1.5 * 1024 * 1024
      ) {
        return res.status(400).json({
          success: false,
          code: 'AUTH_INVALID_AVATAR',
          message: 'Profile photo must be a valid PNG, JPEG, or WebP image under 1.5MB.',
        });
      } else {
        req.user.avatar = avatar;
      }
    }

    await req.user.save();
    res.json({
      success: true,
      user: req.user.toSafeJSON(),
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  register,
  login,
  getMe,
  updateSettings,
};
