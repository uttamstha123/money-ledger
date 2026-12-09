const Transaction = require('../models/Transaction');

function round2(value) {
  return Math.round((Number(value || 0) + Number.EPSILON) * 100) / 100;
}

function isPendingEntryStatus(status) {
  return status === 'Borrow' || status === 'To Be Received';
}

function getExpectedSettlementStatus(pendingStatus) {
  if (pendingStatus === 'Borrow') return 'Paid';
  if (pendingStatus === 'To Be Received') return 'Received';
  return null;
}

/**
 * Computes two-flow totals directly from transactions:
 * - Payable flow: Borrow vs Paid -> pendingToPay = max(0, totalBorrowed - totalPaid)
 * - Receivable flow: To Be Received vs Received -> pendingToReceive = max(0, totalToBeReceived - totalReceived)
 * - Net position: pendingToReceive - pendingToPay (positive = owed to me, negative = I owe)
 */
function summarizeTransactions(transactions) {
  let totalBorrowed = 0;
  let totalPaid = 0;
  let totalToBeReceived = 0;
  let totalReceived = 0;

  for (const tx of transactions) {
    if (tx.status === 'Borrow') {
      totalBorrowed += tx.amount;
    } else if (tx.status === 'Paid') {
      totalPaid += tx.amount;
    } else if (tx.status === 'To Be Received') {
      totalToBeReceived += tx.amount;
    } else if (tx.status === 'Received') {
      totalReceived += tx.amount;
    }
  }

  totalBorrowed = round2(totalBorrowed);
  totalPaid = round2(totalPaid);
  totalToBeReceived = round2(totalToBeReceived);
  totalReceived = round2(totalReceived);

  const pendingToPay = Math.max(0, round2(totalBorrowed - totalPaid));
  const pendingToReceive = Math.max(0, round2(totalToBeReceived - totalReceived));
  const netPosition = round2(pendingToReceive - pendingToPay);

  return {
    totalBorrowed,
    totalPaid,
    pendingToPay,
    totalToBeReceived,
    totalReceived,
    pendingToReceive,
    netPosition,
    transactionCount: transactions.length,
  };
}

/**
 * Attaches settledAmount, remainingAmount, settlementState, and latestSettlementDate
 * to Borrow and To Be Received entries by aggregating linked Paid / Received children.
 */
async function attachSettlementDetails(userId, transactions) {
  const pendingIds = transactions
    .filter((tx) => isPendingEntryStatus(tx.status))
    .map((tx) => tx._id);

  const settlementMap = new Map();

  if (pendingIds.length > 0) {
    const settlements = await Transaction.aggregate([
      {
        $match: {
          user: userId,
          status: { $in: ['Paid', 'Received'] },
          parentTransaction: { $in: pendingIds },
        },
      },
      {
        $group: {
          _id: '$parentTransaction',
          settledAmount: { $sum: '$amount' },
          settlementCount: { $sum: 1 },
          latestSettlementDate: { $max: { $ifNull: ['$settlementDate', '$date'] } },
        },
      },
    ]);

    for (const row of settlements) {
      settlementMap.set(String(row._id), {
        settledAmount: round2(row.settledAmount),
        settlementCount: row.settlementCount,
        latestSettlementDate: row.latestSettlementDate || null,
      });
    }
  }

  return transactions.map((tx) => {
    const plain = typeof tx.toObject === 'function' ? tx.toObject() : { ...tx };
    if (!isPendingEntryStatus(plain.status)) {
      return {
        ...plain,
        settledAmount: 0,
        remainingAmount: 0,
        settlementState: plain.status,
        latestSettlementDate: plain.settlementDate || plain.date || null,
      };
    }

    const rep = settlementMap.get(String(plain._id)) || {
      settledAmount: 0,
      settlementCount: 0,
      latestSettlementDate: null,
    };
    const remainingAmount = Math.max(0, round2(plain.amount - rep.settledAmount));
    let settlementState = 'Pending';
    if (remainingAmount <= 0) {
      settlementState = plain.status === 'Borrow' ? 'Paid' : 'Received';
    } else if (rep.settledAmount > 0) {
      settlementState = 'Partial';
    }

    return {
      ...plain,
      settledAmount: rep.settledAmount,
      settlementCount: rep.settlementCount,
      remainingAmount,
      settlementState,
      latestSettlementDate: rep.latestSettlementDate,
    };
  });
}

module.exports = {
  round2,
  isPendingEntryStatus,
  getExpectedSettlementStatus,
  summarizeTransactions,
  attachSettlementDetails,
};
