const express = require('express');
const router = express.Router();

const verifyToken = require('../middleware/authMiddleware');
const authorizeRole = require('../middleware/roleMiddleware');

const {
    getExamResults,
    getStudentResultDetails,
    getReportCard
} = require('../controllers/resultController');

// 1. Overall examination results
router.get(
    '/exam/:examId/class/:classId/section/:sectionId',
    verifyToken,
    authorizeRole('SCHOOL_ADMIN'),
    getExamResults
);

// 2. Student subject-wise results
router.get(
    '/exam/:examId/student/:studentId',
    verifyToken,
    authorizeRole('SCHOOL_ADMIN'),
    getStudentResultDetails
);

// 3. Complete student report card
router.get(
    '/exam/:examId/student/:studentId/report-card',
    verifyToken,
    authorizeRole('SCHOOL_ADMIN'),
    getReportCard
);

module.exports = router;