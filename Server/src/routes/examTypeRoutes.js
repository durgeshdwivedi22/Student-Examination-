const express = require('express');
const router = express.Router();
const verifyToken = require('../middleware/authMiddleware');
const authorizeRole = require('../middleware/roleMiddleware');
const {
    getExamTypes,
    createExamType,
    updateExamType,
    deactivateExamType,
    activateExamType
} = require('../controllers/examTypeController');

router.get('/', verifyToken, authorizeRole('SCHOOL_ADMIN'), getExamTypes);
router.post('/create', verifyToken, authorizeRole('SCHOOL_ADMIN'), createExamType);
router.put('/:examTypeId', verifyToken, authorizeRole('SCHOOL_ADMIN'), updateExamType);
router.patch('/:examTypeId/deactivate', verifyToken, authorizeRole('SCHOOL_ADMIN'), deactivateExamType);
router.patch('/:examTypeId/activate', verifyToken, authorizeRole('SCHOOL_ADMIN'), activateExamType);

module.exports = router;
