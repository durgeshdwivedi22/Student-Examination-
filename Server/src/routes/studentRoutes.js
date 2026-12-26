const express = require('express');
const router = express.Router();

const verifyToken = require('../middleware/authMiddleware');
const authorizeRole = require('../middleware/roleMiddleware');

const {
    createStudent,
    getStudents,
    getStudentsByClass,
    deactivateStudent,
    updateStudent,
    activateStudent,
    deleteStudent
} = require('../controllers/studentController');

// Register Student
router.post(
    '/create',
    verifyToken,
    authorizeRole('SCHOOL_ADMIN'),
    createStudent
);

// Get All Students
router.get(
    '/',
    verifyToken,
    authorizeRole('SCHOOL_ADMIN'),
    getStudents
);

router.patch('/:studentId/deactivate', verifyToken, authorizeRole('SCHOOL_ADMIN'), deactivateStudent);
router.patch('/:studentId/activate', verifyToken, authorizeRole('SCHOOL_ADMIN'), activateStudent);
router.put('/:studentId', verifyToken, authorizeRole('SCHOOL_ADMIN'), updateStudent);
router.delete('/:studentId', verifyToken, authorizeRole('SCHOOL_ADMIN'), deleteStudent);

// Get Students by Class and Section
router.get(
    '/class/:classId/section/:sectionId',
    verifyToken,
    authorizeRole('SCHOOL_ADMIN'),
    getStudentsByClass
);

module.exports = router;