const express = require('express');
const router = express.Router();

const verifyToken = require('../middleware/authMiddleware');
const authorizeRole = require('../middleware/roleMiddleware');

const {
    createExamination,
    getExaminations,
    getExaminationById,
    deactivateExamination,
    updateExamination,
    activateExamination,
    deleteExamination
} = require('../controllers/examinationController');

router.post(
    '/create',
    verifyToken,
    authorizeRole('SCHOOL_ADMIN'),
    createExamination
);

router.get(
    '/',
    verifyToken,
    authorizeRole('SCHOOL_ADMIN'),
    getExaminations
);

router.get(
    '/:examId',
    verifyToken,
    authorizeRole('SCHOOL_ADMIN'),
    getExaminationById
);

router.patch(
    '/:examId/deactivate',
    verifyToken,
    authorizeRole('SCHOOL_ADMIN'),
    deactivateExamination
);

router.put('/:examId', verifyToken, authorizeRole('SCHOOL_ADMIN'), updateExamination);
router.patch('/:examId/activate', verifyToken, authorizeRole('SCHOOL_ADMIN'), activateExamination);
router.delete('/:examId', verifyToken, authorizeRole('SCHOOL_ADMIN'), deleteExamination);

module.exports = router;