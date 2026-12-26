const express = require('express');
const router = express.Router();

const verifyToken = require('../middleware/authMiddleware');
const authorizeRole = require('../middleware/roleMiddleware');

const {
    createSchedule,
    getSchedules,
    getSchedulesByExam,
    updateSchedule,
    deleteSchedule
} = require('../controllers/examinationScheduleController');

router.post(
    '/create',
    verifyToken,
    authorizeRole('SCHOOL_ADMIN'),
    createSchedule
);

router.get(
    '/',
    verifyToken,
    authorizeRole('SCHOOL_ADMIN'),
    getSchedules
);

router.get(
    '/exam/:examId',
    verifyToken,
    authorizeRole('SCHOOL_ADMIN'),
    getSchedulesByExam
);

router.put('/:scheduleId', verifyToken, authorizeRole('SCHOOL_ADMIN'), updateSchedule);
router.delete('/:scheduleId', verifyToken, authorizeRole('SCHOOL_ADMIN'), deleteSchedule);

module.exports = router;