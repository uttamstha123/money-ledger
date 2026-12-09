const express = require('express');
const {
  listTransactions,
  createTransaction,
  updateTransaction,
  deleteTransaction,
  settleTransaction,
  exportTransactionsCSV,
} = require('../controllers/transactionController');
const { protect } = require('../middleware/auth');

const router = express.Router();

router.use(protect);

router.get('/export', exportTransactionsCSV);
router.get('/', listTransactions);
router.post('/', createTransaction);
router.patch('/:id', updateTransaction);
router.delete('/:id', deleteTransaction);
router.post('/:id/settle', settleTransaction);
router.post('/:id/repay', settleTransaction);

module.exports = router;
