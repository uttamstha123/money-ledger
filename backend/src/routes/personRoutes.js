const express = require('express');
const {
  listPeople,
  getPersonById,
  createPerson,
  updatePerson,
  deletePerson,
} = require('../controllers/personController');
const { protect } = require('../middleware/auth');

const router = express.Router();

router.use(protect);

router.get('/', listPeople);
router.post('/', createPerson);
router.get('/:id', getPersonById);
router.patch('/:id', updatePerson);
router.delete('/:id', deletePerson);

module.exports = router;
