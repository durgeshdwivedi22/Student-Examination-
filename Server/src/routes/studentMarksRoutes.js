const express = require('express');
const router = express.Router();

const verifyToken = require('../middleware/authMiddleware');
const authorizeRole = require('../middleware/roleMiddleware');

const {
    getStudentsForSchedule,
    getTeacherSchedules,
    enterMarksBulk,
    getAssignedConfigurations,
    getStudentsForAssignmentMarks,
    saveAssignmentMarksBulk,
    deleteAssignmentMarksBulk
} = require('../controllers/studentMarksController');

router.get('/assigned-configurations', verifyToken, authorizeRole('TEACHER'), getAssignedConfigurations);
router.get('/assignment/:assignmentId/students', verifyToken, authorizeRole('TEACHER'), getStudentsForAssignmentMarks);
router.post('/assignment/:assignmentId/bulk', verifyToken, authorizeRole('TEACHER'), saveAssignmentMarksBulk);
router.put('/assignment/:assignmentId/bulk', verifyToken, authorizeRole('TEACHER'), saveAssignmentMarksBulk);
router.delete('/assignment/:assignmentId/bulk', verifyToken, authorizeRole('TEACHER'), deleteAssignmentMarksBulk);

router.get('/schedules', verifyToken, authorizeRole('TEACHER'), getTeacherSchedules);

router.get(
    '/schedule/:scheduleId/students',
    verifyToken,
    authorizeRole('TEACHER'),
    getStudentsForSchedule
);

router.post(
    '/bulk',
    verifyToken,
    authorizeRole('TEACHER'),
    enterMarksBulk
);

module.exports = router;