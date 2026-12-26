const express = require('express');
const router = express.Router();

const verifyToken = require('../middleware/authMiddleware');
const authorizeRole = require('../middleware/roleMiddleware');

const {
    getMyAssignments,
    getStudentsForAssignment,
    createAssignment,
    getAssignments,
    deactivateAssignment,
    activateAssignment,
    updateAssignment,
    deleteAssignment
} = require('../controllers/teacherAssignmentController');

router.get('/mine', verifyToken, authorizeRole('TEACHER'), getMyAssignments);
router.get('/mine/:assignmentId/students', verifyToken, authorizeRole('TEACHER'), getStudentsForAssignment);

router.post(
    '/create',
    verifyToken,
    authorizeRole('SCHOOL_ADMIN'),
    createAssignment
);

router.get(
    '/',
    verifyToken,
    authorizeRole('SCHOOL_ADMIN'),
    getAssignments
);

router.patch('/:assignmentId/deactivate', verifyToken, authorizeRole('SCHOOL_ADMIN'), deactivateAssignment);
router.patch('/:assignmentId/activate', verifyToken, authorizeRole('SCHOOL_ADMIN'), activateAssignment);
router.put('/:assignmentId', verifyToken, authorizeRole('SCHOOL_ADMIN'), updateAssignment);
router.delete('/:assignmentId', verifyToken, authorizeRole('SCHOOL_ADMIN'), deleteAssignment);

module.exports = router;