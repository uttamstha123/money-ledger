const mongoose = require('mongoose');
const Person = require('../models/Person');
const Transaction = require('../models/Transaction');
const { isValidObjectId } = require('../utils/validators');
const { round2, attachSettlementDetails } = require('../utils/ledgerCalc');

const MONTH_LABELS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

async function getDashboard(req, res, next) {
  try {
    const userId = req.user._id;
    const requestedDays = parseInt(req.query.overdueDays, 10);
    const overdueDays =
      Number.isInteger(requestedDays) && requestedDays >= 1 && requestedDays <= 3650
        ? requestedDays
        : req.user.overdueDaysThreshold || 30;

    // 1. Aggregate per-person two-flow balances directly from transactions
    const perPersonAgg = await Transaction.aggregate([
      { $match: { user: userId } },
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
    ]);

    const peopleDocs = await Person.find({ user: userId }).select('name phone').lean();
    const personMap = new Map(peopleDocs.map((p) => [String(p._id), p]));

    let totalBorrowed = 0;
    let totalPaid = 0;
    let totalToBeReceived = 0;
    let totalReceived = 0;
    let totalTransactions = 0;

    const personBalances = [];
    const personPendingPayMap = new Map();
    const personPendingReceiveMap = new Map();

    for (const row of perPersonAgg) {
      const pBorrowed = round2(row.totalBorrowed);
      const pPaid = round2(row.totalPaid);
      const pToBeRec = round2(row.totalToBeReceived);
      const pRec = round2(row.totalReceived);

      const pPendingToPay = Math.max(0, round2(pBorrowed - pPaid));
      const pPendingToReceive = Math.max(0, round2(pToBeRec - pRec));
      const pNetPosition = round2(pPendingToReceive - pPendingToPay);

      totalBorrowed += pBorrowed;
      totalPaid += pPaid;
      totalToBeReceived += pToBeRec;
      totalReceived += pRec;
      totalTransactions += row.transactionCount;

      personPendingPayMap.set(String(row._id), pPendingToPay);
      personPendingReceiveMap.set(String(row._id), pPendingToReceive);

      const personInfo = personMap.get(String(row._id));
      if (personInfo) {
        personBalances.push({
          _id: personInfo._id,
          name: personInfo.name,
          phone: personInfo.phone || '',
          totalBorrowed: pBorrowed,
          totalPaid: pPaid,
          pendingToPay: pPendingToPay,
          totalToBeReceived: pToBeRec,
          totalReceived: pRec,
          pendingToReceive: pPendingToReceive,
          netPosition: pNetPosition,
          transactionCount: row.transactionCount,
          lastTransactionDate: row.lastTransactionDate,
        });
      }
    }

    totalBorrowed = round2(totalBorrowed);
    totalPaid = round2(totalPaid);
    totalToBeReceived = round2(totalToBeReceived);
    totalReceived = round2(totalReceived);

    const totalToPay = Math.max(0, round2(totalBorrowed - totalPaid));
    const totalToReceive = Math.max(0, round2(totalToBeReceived - totalReceived));
    const netPosition = round2(totalToReceive - totalToPay);

    const topToReceivePeople = personBalances
      .filter((p) => p.pendingToReceive > 0)
      .sort((a, b) => b.pendingToReceive - a.pendingToReceive)
      .slice(0, 5);

    const topToPayPeople = personBalances
      .filter((p) => p.pendingToPay > 0)
      .sort((a, b) => b.pendingToPay - a.pendingToPay)
      .slice(0, 5);

    const peopleWithPendingCount = personBalances.filter(
      (p) => p.pendingToPay > 0 || p.pendingToReceive > 0
    ).length;

    // 2. Recent transactions
    const rawRecent = await Transaction.find({ user: userId })
      .sort({ date: -1, createdAt: -1 })
      .limit(8)
      .populate('person', 'name phone')
      .lean();
    const recentTransactions = await attachSettlementDetails(userId, rawRecent);

    // 3. Overdue / old pending entries (both Borrow and To Be Received)
    const cutoffDate = new Date();
    cutoffDate.setHours(23, 59, 59, 999);
    cutoffDate.setDate(cutoffDate.getDate() - overdueDays);

    const rawOverdueCandidates = await Transaction.find({
      user: userId,
      status: { $in: ['Borrow', 'To Be Received'] },
      date: { $lte: cutoffDate },
    })
      .sort({ date: 1 })
      .populate('person', 'name phone')
      .lean();

    const enrichedOverdue = await attachSettlementDetails(userId, rawOverdueCandidates);
    const nowMs = Date.now();
    const overdueEntries = enrichedOverdue
      .filter((tx) => {
        const pid = String(tx.person?._id || tx.person);
        const sidePending =
          tx.status === 'Borrow'
            ? personPendingPayMap.get(pid) || 0
            : personPendingReceiveMap.get(pid) || 0;
        return tx.remainingAmount > 0 && sidePending > 0;
      })
      .map((tx) => {
        const daysPending = Math.floor((nowMs - new Date(tx.date).getTime()) / (1000 * 60 * 60 * 24));
        return {
          ...tx,
          daysPending,
        };
      });

    res.json({
      success: true,
      summary: {
        totalBorrowed,
        totalPaid,
        totalToPay,
        totalToBeReceived,
        totalReceived,
        totalToReceive,
        netPosition,
        peopleWithPendingCount,
        totalPeopleCount: peopleDocs.length,
        totalTransactions,
        overdueCount: overdueEntries.length,
        overdueDays,
      },
      topToReceivePeople,
      topToPayPeople,
      recentTransactions,
      overdueEntries,
    });
  } catch (error) {
    next(error);
  }
}

async function getMonthlyCharts(req, res, next) {
  try {
    const userId = req.user._id;
    const currentYear = new Date().getFullYear();
    const year = parseInt(req.query.year, 10) || currentYear;
    const { personId } = req.query;

    const baseMatch = { user: userId };
    if (personId && personId !== 'all') {
      if (!isValidObjectId(personId)) {
        return res.status(400).json({ success: false, message: 'Invalid personId parameter.' });
      }
      baseMatch.person = new mongoose.Types.ObjectId(personId);
    }

    const yearsAgg = await Transaction.aggregate([
      { $match: baseMatch },
      { $group: { _id: { $year: '$date' } } },
      { $sort: { _id: -1 } },
    ]);
    const yearSet = new Set(yearsAgg.map((y) => y._id));
    yearSet.add(currentYear);
    yearSet.add(year);
    const availableYears = Array.from(yearSet).sort((a, b) => b - a);

    const startOfYear = new Date(Date.UTC(year, 0, 1, 0, 0, 0, 0));
    const endOfYear = new Date(Date.UTC(year, 11, 31, 23, 59, 59, 999));

    // Carry-forward balances from before the selected year
    const priorAgg = await Transaction.aggregate([
      { $match: { ...baseMatch, date: { $lt: startOfYear } } },
      {
        $group: {
          _id: null,
          borrow: { $sum: { $cond: [{ $eq: ['$status', 'Borrow'] }, '$amount', 0] } },
          paid: { $sum: { $cond: [{ $eq: ['$status', 'Paid'] }, '$amount', 0] } },
          toBeReceived: { $sum: { $cond: [{ $eq: ['$status', 'To Be Received'] }, '$amount', 0] } },
          received: { $sum: { $cond: [{ $eq: ['$status', 'Received'] }, '$amount', 0] } },
        },
      },
    ]);

    let runningToPay = round2((priorAgg[0]?.borrow || 0) - (priorAgg[0]?.paid || 0));
    let runningToReceive = round2((priorAgg[0]?.toBeReceived || 0) - (priorAgg[0]?.received || 0));
    const carryForwardNetPosition = round2(
      Math.max(0, runningToReceive) - Math.max(0, runningToPay)
    );

    const monthlyAgg = await Transaction.aggregate([
      {
        $match: {
          ...baseMatch,
          date: { $gte: startOfYear, $lte: endOfYear },
        },
      },
      {
        $group: {
          _id: { $month: '$date' },
          borrow: { $sum: { $cond: [{ $eq: ['$status', 'Borrow'] }, '$amount', 0] } },
          paid: { $sum: { $cond: [{ $eq: ['$status', 'Paid'] }, '$amount', 0] } },
          toBeReceived: { $sum: { $cond: [{ $eq: ['$status', 'To Be Received'] }, '$amount', 0] } },
          received: { $sum: { $cond: [{ $eq: ['$status', 'Received'] }, '$amount', 0] } },
          count: { $sum: 1 },
        },
      },
    ]);

    const monthMap = new Map(monthlyAgg.map((m) => [m._id, m]));

    let yearBorrow = 0;
    let yearPaid = 0;
    let yearToBeReceived = 0;
    let yearReceived = 0;

    const months = MONTH_LABELS.map((label, idx) => {
      const monthNum = idx + 1;
      const row = monthMap.get(monthNum);
      const borrow = round2(row?.borrow || 0);
      const paid = round2(row?.paid || 0);
      const toBeReceived = round2(row?.toBeReceived || 0);
      const received = round2(row?.received || 0);

      runningToPay = round2(runningToPay + borrow - paid);
      runningToReceive = round2(runningToReceive + toBeReceived - received);

      const pendingToPayEnd = Math.max(0, runningToPay);
      const pendingToReceiveEnd = Math.max(0, runningToReceive);
      const netPositionEndOfMonth = round2(pendingToReceiveEnd - pendingToPayEnd);

      yearBorrow = round2(yearBorrow + borrow);
      yearPaid = round2(yearPaid + paid);
      yearToBeReceived = round2(yearToBeReceived + toBeReceived);
      yearReceived = round2(yearReceived + received);

      return {
        month: monthNum,
        label,
        borrow,
        paid,
        toBeReceived,
        received,
        pendingToPayEnd,
        pendingToReceiveEnd,
        netPositionEndOfMonth,
        transactionCount: row?.count || 0,
      };
    });

    res.json({
      success: true,
      year,
      personId: personId || 'all',
      availableYears,
      carryForwardNetPosition,
      yearTotals: {
        borrow: yearBorrow,
        paid: yearPaid,
        toBeReceived: yearToBeReceived,
        received: yearReceived,
        endingNetPosition: months[11]?.netPositionEndOfMonth || 0,
      },
      months,
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getDashboard,
  getMonthlyCharts,
};
