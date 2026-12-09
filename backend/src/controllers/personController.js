const Person = require('../models/Person');
const Transaction = require('../models/Transaction');
const { normalizeName, cleanDisplayName } = require('../utils/normalizeName');
const { isValidObjectId, validatePhone } = require('../utils/validators');
const { round2, summarizeTransactions, attachSettlementDetails } = require('../utils/ledgerCalc');

async function listPeople(req, res, next) {
  try {
    const userId = req.user._id;
    const { q, pendingOnly } = req.query;

    const personFilter = { user: userId };
    if (q && typeof q === 'string' && q.trim()) {
      const escaped = q.normalize('NFC').trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      personFilter.$or = [
        { name: { $regex: escaped, $options: 'i' } },
        { phone: { $regex: escaped, $options: 'i' } },
      ];
    }

    const people = await Person.find(personFilter).sort({ name: 1 }).lean();

    const personIds = people.map((p) => p._id);
    const stats = personIds.length
      ? await Transaction.aggregate([
          {
            $match: {
              user: userId,
              person: { $in: personIds },
            },
          },
          {
            $group: {
              _id: '$person',
              totalBorrowed: {
                $sum: { $cond: [{ $eq: ['$status', 'Borrow'] }, '$amount', 0] },
              },
              totalPaid: {
                $sum: { $cond: [{ $eq: ['$status', 'Paid'] }, '$amount', 0] },
              },
              totalToBeReceived: {
                $sum: { $cond: [{ $eq: ['$status', 'To Be Received'] }, '$amount', 0] },
              },
              totalReceived: {
                $sum: { $cond: [{ $eq: ['$status', 'Received'] }, '$amount', 0] },
              },
              transactionCount: { $sum: 1 },
              lastTransactionDate: { $max: '$date' },
            },
          },
        ])
      : [];

    const statsMap = new Map(stats.map((s) => [String(s._id), s]));

    let enriched = people.map((person) => {
      const s = statsMap.get(String(person._id));
      const totalBorrowed = round2(s?.totalBorrowed || 0);
      const totalPaid = round2(s?.totalPaid || 0);
      const totalToBeReceived = round2(s?.totalToBeReceived || 0);
      const totalReceived = round2(s?.totalReceived || 0);

      const pendingToPay = Math.max(0, round2(totalBorrowed - totalPaid));
      const pendingToReceive = Math.max(0, round2(totalToBeReceived - totalReceived));
      const netPosition = round2(pendingToReceive - pendingToPay);

      return {
        ...person,
        totalBorrowed,
        totalPaid,
        pendingToPay,
        totalToBeReceived,
        totalReceived,
        pendingToReceive,
        netPosition,
        transactionCount: s?.transactionCount || 0,
        lastTransactionDate: s?.lastTransactionDate || null,
      };
    });

    if (pendingOnly === 'true') {
      enriched = enriched.filter((p) => p.pendingToPay > 0 || p.pendingToReceive > 0);
    }

    res.json({
      success: true,
      count: enriched.length,
      people: enriched,
    });
  } catch (error) {
    next(error);
  }
}

async function getPersonById(req, res, next) {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: 'Invalid person ID.' });
    }

    const person = await Person.findOne({ _id: id, user: req.user._id }).lean();
    if (!person) {
      return res.status(404).json({ success: false, message: 'Person not found.' });
    }

    const rawTransactions = await Transaction.find({
      user: req.user._id,
      person: person._id,
    })
      .sort({ date: -1, createdAt: -1 })
      .populate('person', 'name phone')
      .lean();

    const transactions = await attachSettlementDetails(req.user._id, rawTransactions);
    const summary = summarizeTransactions(rawTransactions);

    res.json({
      success: true,
      person: {
        ...person,
        ...summary,
      },
      summary,
      transactions,
    });
  } catch (error) {
    next(error);
  }
}

async function createPerson(req, res, next) {
  try {
    const { name, phone, notes } = req.body;
    const cleaned = cleanDisplayName(name);
    if (!cleaned) {
      return res.status(400).json({
        success: false,
        message: 'Person name is required.',
      });
    }

    const phoneCheck = validatePhone(phone);
    if (!phoneCheck.valid) {
      return res.status(400).json({ success: false, message: phoneCheck.message });
    }

    const normalized = normalizeName(cleaned);
    const existing = await Person.findOne({
      user: req.user._id,
      normalizedName: normalized,
    });

    if (existing) {
      return res.status(409).json({
        success: false,
        message: `"${existing.name}" already exists in your people list.`,
        person: existing,
      });
    }

    const person = await Person.create({
      user: req.user._id,
      name: cleaned,
      normalizedName: normalized,
      phone: phoneCheck.value,
      notes: typeof notes === 'string' ? notes.trim() : '',
    });

    res.status(201).json({
      success: true,
      person,
    });
  } catch (error) {
    next(error);
  }
}

async function updatePerson(req, res, next) {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: 'Invalid person ID.' });
    }

    const person = await Person.findOne({ _id: id, user: req.user._id });
    if (!person) {
      return res.status(404).json({ success: false, message: 'Person not found.' });
    }

    const { name, phone, notes } = req.body;

    if (name !== undefined) {
      const cleaned = cleanDisplayName(name);
      if (!cleaned) {
        return res.status(400).json({
          success: false,
          message: 'Person name cannot be empty.',
        });
      }
      const normalized = normalizeName(cleaned);
      const duplicate = await Person.findOne({
        user: req.user._id,
        normalizedName: normalized,
        _id: { $ne: person._id },
      });
      if (duplicate) {
        return res.status(409).json({
          success: false,
          message: `Another person named "${duplicate.name}" already exists.`,
        });
      }
      person.name = cleaned;
      person.normalizedName = normalized;
    }

    if (phone !== undefined) {
      const phoneCheck = validatePhone(phone);
      if (!phoneCheck.valid) {
        return res.status(400).json({ success: false, message: phoneCheck.message });
      }
      person.phone = phoneCheck.value;
    }

    if (notes !== undefined) {
      person.notes = typeof notes === 'string' ? notes.trim() : '';
    }

    await person.save();

    res.json({
      success: true,
      person,
    });
  } catch (error) {
    next(error);
  }
}

async function deletePerson(req, res, next) {
  try {
    const { id } = req.params;
    const { force } = req.query;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: 'Invalid person ID.' });
    }

    const person = await Person.findOne({ _id: id, user: req.user._id });
    if (!person) {
      return res.status(404).json({ success: false, message: 'Person not found.' });
    }

    const txCount = await Transaction.countDocuments({
      user: req.user._id,
      person: person._id,
    });

    if (txCount > 0 && force !== 'true') {
      return res.status(400).json({
        success: false,
        message: `${person.name} has ${txCount} transaction(s). Delete their transactions first or confirm cascade deletion.`,
      });
    }

    if (txCount > 0 && force === 'true') {
      await Transaction.deleteMany({ user: req.user._id, person: person._id });
    }

    await person.deleteOne();

    res.json({
      success: true,
      message: `${person.name} has been deleted.`,
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  listPeople,
  getPersonById,
  createPerson,
  updatePerson,
  deletePerson,
};
