const express = require('express');
const { getDashboard, getMonthlyCharts } = require('../controllers/dashboardController');
const { protect } = require('../middleware/auth');

const router = express.Router();

router.use(protect);

router.get('/', getDashboard);
router.get('/monthly', getMonthlyCharts);

module.exports = router;
