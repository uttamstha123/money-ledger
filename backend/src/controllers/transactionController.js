const Person = require('../models/Person');
const Transaction = require('../models/Transaction');
const { normalizeName, cleanDisplayName } = require('../utils/normalizeName');
const {
  VALID_STATUSES,
  PENDING_STATUSES,
  isValidObjectId,
  parsePositiveAmount,
  parseValidDate,
  validatePhone,
} = require('../utils/validators');
const {
  round2,
  isPendingEntryStatus,
  getExpectedSettlementStatus,
  summarizeTransactions,
  attachSettlementDetails,
} = require('../utils/ledgerCalc');

async function resolvePersonForUser(userId, { personId, name, phone }) {
  if (personId) {
    if (!isValidObjectId(personId)) {
      const err = new Error('Invalid person ID.');
      err.statusCode = 400;
      throw err;
    }
    const existing = await Person.findOne({ _id: personId, user: userId });
    if (!existing) {
      const err = new Error('Selected person not found.');
      err.statusCode = 404;
      throw err;
    }
    return { person: existing, created: false };
  }

  const cleaned = cleanDisplayName(name);
  if (!cleaned) {
    const err = new Error('Person name is required.');
    err.statusCode = 400;
    throw err;
  }

  const normalized = normalizeName(cleaned);
  let person = await Person.findOne({ user: userId, normalizedName: normalized });
  if (person) {
    return { person, created: false };
  }

  const phoneCheck = validatePhone(phone);
  if (!phoneCheck.valid) {
    const err = new Error(phoneCheck.message);
    err.statusCode = 400;
    throw err;
  }

  try {
    person = await Person.create({
      user: userId,
      name: cleaned,
      normalizedName: normalized,
      phone: phoneCheck.value,
    });
    return { person, created: true };
  } catch (error) {
    if (error.code === 11000) {
      const raceExisting = await Person.findOne({ user: userId, normalizedName: normalized });
      if (raceExisting) return { person: raceExisting, created: false };
    }
    throw error;
  }
}

async function buildTransactionFilter(userId, query) {
  const filter = { user: userId };
  const { search, personId, status, startDate, endDate, minAmount, maxAmount } = query;

  if (personId) {
    if (!isValidObjectId(personId)) {
      const err = new Error('Invalid personId filter.');
      err.statusCode = 400;
      throw err;
    }
    filter.person = personId;
  }

  if (status && status !== 'All') {
    if (status === 'Pending') {
      filter.status = { $in: PENDING_STATUSES };
    } else if (VALID_STATUSES.includes(status)) {
      filter.status = status;
    } else {
      const err = new Error('Invalid status filter.');
      err.statusCode = 400;
      throw err;
    }
  }

  if (startDate || endDate) {
    filter.date = {};
    if (startDate) {
      const d = parseValidDate(startDate);
      if (!d) {
        const err = new Error('Invalid startDate filter.');
        err.statusCode = 400;
        throw err;
      }
      d.setHours(0, 0, 0, 0);
      filter.date.$gte = d;
    }
    if (endDate) {
      const d = parseValidDate(endDate);
      if (!d) {
        const err = new Error('Invalid endDate filter.');
        err.statusCode = 400;
        throw err;
      }
      d.setHours(23, 59, 59, 999);
      filter.date.$lte = d;
    }
  }

  if (minAmount !== undefined && minAmount !== '') {
    const min = Number(minAmount);
    if (!Number.isFinite(min) || min < 0) {
      const err = new Error('Invalid minAmount filter.');
      err.statusCode = 400;
      throw err;
    }
    filter.amount = { ...(filter.amount || {}), $gte: min };
  }

  if (maxAmount !== undefined && maxAmount !== '') {
    const max = Number(maxAmount);
    if (!Number.isFinite(max) || max < 0) {
      const err = new Error('Invalid maxAmount filter.');
      err.statusCode = 400;
      throw err;
    }
    filter.amount = { ...(filter.amount || {}), $lte: max };
  }

  if (search && typeof search === 'string' && search.trim()) {
    const escaped = search.normalize('NFC').trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escaped, 'i');

    const matchingPeople = await Person.find({
      user: userId,
      name: regex,
    })
      .select('_id')
      .lean();

    const matchingPersonIds = matchingPeople.map((p) => p._id);

    if (personId) {
      filter.$or = [{ remark: regex }];
    } else {
      filter.$or = [{ remark: regex }, { person: { $in: matchingPersonIds } }];
    }
  }

  return filter;
}

async function listTransactions(req, res, next) {
  try {
    const userId = req.user._id;
    const filter = await buildTransactionFilter(userId, req.query);

    const sortField = ['date', 'amount', 'createdAt'].includes(req.query.sortBy)
      ? req.query.sortBy
      : 'date';
    const sortDir = req.query.sortOrder === 'asc' ? 1 : -1;
    const sortObj = { [sortField]: sortDir, createdAt: -1 };

    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 25));
    const skip = (page - 1) * limit;

    const [totalCount, rawTransactions, allFilteredForTotals] = await Promise.all([
      Transaction.countDocuments(filter),
      Transaction.find(filter)
        .sort(sortObj)
        .skip(skip)
        .limit(limit)
        .populate('person', 'name phone')
        .lean(),
      Transaction.find(filter).select('amount status').lean(),
    ]);

    const transactions = await attachSettlementDetails(userId, rawTransactions);
    const filteredTotals = summarizeTransactions(allFilteredForTotals);

    res.json({
      success: true,
      transactions,
      filteredTotals,
      pagination: {
        page,
        limit,
        totalCount,
        totalPages: Math.max(1, Math.ceil(totalCount / limit)),
      },
    });
  } catch (error) {
    next(error);
  }
}

function validateScreenshotDataUrl(value) {
  if (value === undefined || value === null || value === '') {
    return { valid: true, value: '' };
  }
  if (typeof value !== 'string') {
    return { valid: false, message: 'Invalid screenshot format.' };
  }
  if (!/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(value)) {
    return { valid: false, message: 'Screenshot must be a PNG, JPEG, or WebP image.' };
  }
  if (value.length > 2 * 1024 * 1024) {
    return { valid: false, message: 'Screenshot image is too large (max 2MB).' };
  }
  return { valid: true, value };
}

async function createTransaction(req, res, next) {
  try {
    const { personId, name, phone, amount, remark, status, date, settlementDate, parentTransaction, screenshot } = req.body;

    const parsedAmount = parsePositiveAmount(amount);
    if (parsedAmount === null) {
      return res.status(400).json({
        success: false,
        code: 'TX_INVALID_AMOUNT',
        message: 'Amount must be a positive number greater than 0.',
      });
    }

    if (!VALID_STATUSES.includes(status)) {
      return res.status(400).json({
        success: false,
        code: 'TX_INVALID_STATUS',
        message: 'Status must be "Borrow", "Paid", "To Be Received", or "Received".',
      });
    }

    const parsedDate = date ? parseValidDate(date) : new Date();
    if (!parsedDate) {
      return res.status(400).json({
        success: false,
        code: 'TX_INVALID_DATE',
        message: 'Please provide a valid transaction date.',
      });
    }

    let parsedSettlementDate = null;
    if (status === 'Paid' || status === 'Received') {
      parsedSettlementDate = settlementDate ? parseValidDate(settlementDate) : parsedDate;
      if (!parsedSettlementDate) {
        return res.status(400).json({
          success: false,
          message: 'Please provide a valid settlement date.',
        });
      }
    }

    const { person, created: personCreated } = await resolvePersonForUser(req.user._id, {
      personId,
      name,
      phone,
    });

    let validParentId = null;
    if (parentTransaction && (status === 'Paid' || status === 'Received')) {
      if (!isValidObjectId(parentTransaction)) {
        return res.status(400).json({ success: false, message: 'Invalid parentTransaction ID.' });
      }
      const parent = await Transaction.findOne({
        _id: parentTransaction,
        user: req.user._id,
        person: person._id,
      });
      if (!parent || getExpectedSettlementStatus(parent.status) !== status) {
        return res.status(400).json({
          success: false,
          message: 'Parent transaction does not match this settlement status.',
        });
      }
      validParentId = parent._id;
    }

    const screenshotCheck = validateScreenshotDataUrl(screenshot);
    if (!screenshotCheck.valid) {
      return res.status(400).json({
        success: false,
        code: 'TX_INVALID_SCREENSHOT',
        message: screenshotCheck.message,
      });
    }

    const createdTx = await Transaction.create({
      user: req.user._id,
      person: person._id,
      amount: parsedAmount,
      remark: typeof remark === 'string' ? remark.trim() : '',
      status,
      date: parsedDate,
      settlementDate: parsedSettlementDate,
      parentTransaction: validParentId,
      screenshot: screenshotCheck.value,
    });

    const populated = await Transaction.findById(createdTx._id)
      .populate('person', 'name phone')
      .lean();
    const [enriched] = await attachSettlementDetails(req.user._id, [populated]);

    const personTransactions = await Transaction.find({
      user: req.user._id,
      person: person._id,
    })
      .select('amount status')
      .lean();
    const personSummary = summarizeTransactions(personTransactions);

    res.status(201).json({
      success: true,
      transaction: enriched,
      personCreated,
      person: {
        ...person.toObject(),
        ...personSummary,
      },
    });
  } catch (error) {
    next(error);
  }
}

async function updateTransaction(req, res, next) {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: 'Invalid transaction ID.' });
    }

    const tx = await Transaction.findOne({ _id: id, user: req.user._id });
    if (!tx) {
      return res.status(404).json({ success: false, message: 'Transaction not found.' });
    }

    const { personId, name, amount, remark, status, date, settlementDate, screenshot } = req.body;

    if (personId !== undefined || (name !== undefined && name.trim() !== '')) {
      const { person } = await resolvePersonForUser(req.user._id, { personId, name });
      tx.person = person._id;
    }

    if (amount !== undefined) {
      const parsedAmount = parsePositiveAmount(amount);
      if (parsedAmount === null) {
        return res.status(400).json({
          success: false,
          message: 'Amount must be a positive number greater than 0.',
        });
      }
      tx.amount = parsedAmount;
    }

    if (status !== undefined) {
      if (!VALID_STATUSES.includes(status)) {
        return res.status(400).json({
          success: false,
          message: 'Status must be "Borrow", "Paid", "To Be Received", or "Received".',
        });
      }
      tx.status = status;
      if (isPendingEntryStatus(status)) {
        tx.parentTransaction = null;
        tx.settlementDate = null;
      }
    }

    if (remark !== undefined) {
      tx.remark = typeof remark === 'string' ? remark.trim() : '';
    }

    if (date !== undefined) {
      const parsedDate = parseValidDate(date);
      if (!parsedDate) {
        return res.status(400).json({
          success: false,
          message: 'Please provide a valid transaction date.',
        });
      }
      tx.date = parsedDate;
    }

    if (settlementDate !== undefined && !isPendingEntryStatus(tx.status)) {
      const parsedSettle = settlementDate ? parseValidDate(settlementDate) : null;
      if (settlementDate && !parsedSettle) {
        return res.status(400).json({
          success: false,
          message: 'Please provide a valid settlement date.',
        });
      }
      tx.settlementDate = parsedSettle;
    }

    if (screenshot !== undefined) {
      const screenshotCheck = validateScreenshotDataUrl(screenshot);
      if (!screenshotCheck.valid) {
        return res.status(400).json({
          success: false,
          code: 'TX_INVALID_SCREENSHOT',
          message: screenshotCheck.message,
        });
      }
      tx.screenshot = screenshotCheck.value;
    }

    await tx.save();

    const populated = await Transaction.findById(tx._id).populate('person', 'name phone').lean();
    const [enriched] = await attachSettlementDetails(req.user._id, [populated]);

    res.json({
      success: true,
      transaction: enriched,
    });
  } catch (error) {
    next(error);
  }
}

async function deleteTransaction(req, res, next) {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: 'Invalid transaction ID.' });
    }

    const tx = await Transaction.findOne({ _id: id, user: req.user._id });
    if (!tx) {
      return res.status(404).json({ success: false, message: 'Transaction not found.' });
    }

    await Transaction.updateMany(
      { user: req.user._id, parentTransaction: tx._id },
      { $set: { parentTransaction: null } }
    );

    await tx.deleteOne();

    res.json({
      success: true,
      message: 'Transaction deleted successfully.',
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Settles (fully or partially) a pending Borrow (creates Paid) or To Be Received (creates Received).
 * Stores a separate settlementDate while preserving the original transaction's date.
 */
async function settleTransaction(req, res, next) {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: 'Invalid transaction ID.' });
    }

    const parentTx = await Transaction.findOne({ _id: id, user: req.user._id })
      .populate('person', 'name phone')
      .lean();

    if (!parentTx) {
      return res.status(404).json({ success: false, message: 'Transaction not found.' });
    }

    const targetStatus = getExpectedSettlementStatus(parentTx.status);
    if (!targetStatus) {
      return res.status(400).json({
        success: false,
        message: 'Only "Borrow" or "To Be Received" transactions can be settled.',
      });
    }

    const [enrichedParent] = await attachSettlementDetails(req.user._id, [parentTx]);
    if (enrichedParent.remainingAmount <= 0) {
      return res.status(400).json({
        success: false,
        code: 'TX_ALREADY_SETTLED',
        message: `This ${parentTx.status} entry is already fully settled.`,
      });
    }

    const requestedAmount =
      req.body.amount !== undefined ? parsePositiveAmount(req.body.amount) : enrichedParent.remainingAmount;

    if (requestedAmount === null) {
      return res.status(400).json({
        success: false,
        code: 'TX_INVALID_AMOUNT',
        message: 'Settlement amount must be a positive number.',
      });
    }

    if (requestedAmount > round2(enrichedParent.remainingAmount + 0.001)) {
      return res.status(400).json({
        success: false,
        code: 'TX_OVER_SETTLE',
        message: `Settlement amount cannot exceed the pending amount of Rs. ${enrichedParent.remainingAmount}.`,
      });
    }

    const rawSettleDate = req.body.settlementDate || req.body.date;
    const parsedSettlementDate = rawSettleDate ? parseValidDate(rawSettleDate) : new Date();
    if (!parsedSettlementDate) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a valid settlement date.',
      });
    }

    const actionWord = targetStatus === 'Paid' ? 'Paid' : 'Received';
    const defaultRemark = parentTx.remark
      ? `${actionWord} for: ${parentTx.remark}`
      : `${actionWord} (${requestedAmount >= enrichedParent.remainingAmount ? 'Full' : 'Partial'})`;

    const remark =
      typeof req.body.remark === 'string' && req.body.remark.trim()
        ? req.body.remark.trim()
        : defaultRemark;

    const settlementTx = await Transaction.create({
      user: req.user._id,
      person: parentTx.person._id,
      amount: requestedAmount,
      remark,
      status: targetStatus,
      date: parsedSettlementDate,
      settlementDate: parsedSettlementDate,
      parentTransaction: parentTx._id,
    });

    const populatedSettlement = await Transaction.findById(settlementTx._id)
      .populate('person', 'name phone')
      .lean();
    const [updatedParent] = await attachSettlementDetails(req.user._id, [parentTx]);

    res.status(201).json({
      success: true,
      settlement: populatedSettlement,
      parentTransaction: updatedParent,
    });
  } catch (error) {
    next(error);
  }
}

function escapeCsvCell(value) {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

const CSV_TRANSLATIONS = {
  en: {
    headers: [
      'Original Date',
      'Settlement Date',
      'Person',
      'Phone',
      'Status',
      'Amount (NPR)',
      'Remark',
      'Settlement State',
      'Settled (NPR)',
      'Pending (NPR)',
    ],
    statuses: {
      Borrow: 'Borrow',
      Paid: 'Paid',
      'To Be Received': 'To Be Received',
      Received: 'Received',
    },
    states: {
      Pending: 'Pending',
      Partial: 'Partially Settled',
      Paid: 'Fully Settled',
      Received: 'Fully Settled',
    },
  },
  ne: {
    headers: [
      'सुरु मिति',
      'चुक्ता मिति',
      'व्यक्ति',
      'फोन',
      'प्रकार',
      'रकम (NPR)',
      'कैफियत',
      'अवस्था',
      'चुक्ता रकम (NPR)',
      'बाँकी रकम (NPR)',
    ],
    statuses: {
      Borrow: 'उधार लिएको',
      Paid: 'तिरेको',
      'To Be Received': 'लिन बाँकी',
      Received: 'प्राप्त भएको',
    },
    states: {
      Pending: 'बाँकी',
      Partial: 'आंशिक चुक्ता',
      Paid: 'चुक्ता',
      Received: 'चुक्ता',
    },
  },
};

async function exportTransactionsCSV(req, res, next) {
  try {
    const userId = req.user._id;
    const filter = await buildTransactionFilter(userId, req.query);
    const lang = req.query.lang === 'ne' ? 'ne' : 'en';
    const dict = CSV_TRANSLATIONS[lang];

    const rawTransactions = await Transaction.find(filter)
      .sort({ date: -1, createdAt: -1 })
      .populate('person', 'name phone')
      .lean();

    const transactions = await attachSettlementDetails(userId, rawTransactions);

    const rows = transactions.map((tx) => {
      const dateStr = tx.date ? new Date(tx.date).toISOString().slice(0, 10) : '';
      const settleDateStr = tx.latestSettlementDate
        ? new Date(tx.latestSettlementDate).toISOString().slice(0, 10)
        : '';
      return [
        dateStr,
        settleDateStr,
        tx.person?.name || '',
        tx.person?.phone || '',
        dict.statuses[tx.status] || tx.status,
        tx.amount.toFixed(2),
        tx.remark || '',
        dict.states[tx.settlementState] || tx.settlementState,
        (tx.settledAmount || 0).toFixed(2),
        (tx.remainingAmount || 0).toFixed(2),
      ]
        .map(escapeCsvCell)
        .join(',');
    });

    // Prepend UTF-8 BOM (\uFEFF) so Excel opens Devanagari text cleanly
    const csvContent = `\uFEFF${[dict.headers.map(escapeCsvCell).join(','), ...rows].join('\r\n')}`;
    const filename = `hisab-saathi-transactions-${new Date().toISOString().slice(0, 10)}.csv`;

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(csvContent);
  } catch (error) {
    next(error);
  }
}

module.exports = {
  listTransactions,
  createTransaction,
  updateTransaction,
  deleteTransaction,
  settleTransaction,
  exportTransactionsCSV,
};
