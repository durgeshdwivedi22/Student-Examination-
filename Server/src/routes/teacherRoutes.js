const express = require('express');
const router = express.Router();

const verifyToken = require('../middleware/authMiddleware');
const authorizeRole = require('../middleware/roleMiddleware');

const {
    createTeacher,
    getTeachers,
    deactivateTeacher,
    activateTeacher,
    updateTeacher,
    deleteTeacher
} = require('../controllers/teacherController');

// Create Teacher
router.post(
    '/create',
    verifyToken,
    authorizeRole('SCHOOL_ADMIN'),
    createTeacher
);

// Get All Teachers
router.get(
    '/',
    verifyToken,
    authorizeRole('SCHOOL_ADMIN'),
    getTeachers
);

router.patch('/:teacherId/deactivate', verifyToken, authorizeRole('SCHOOL_ADMIN'), deactivateTeacher);
router.patch('/:teacherId/activate', verifyToken, authorizeRole('SCHOOL_ADMIN'), activateTeacher);
router.put('/:teacherId', verifyToken, authorizeRole('SCHOOL_ADMIN'), updateTeacher);
router.delete('/:teacherId', verifyToken, authorizeRole('SCHOOL_ADMIN'), deleteTeacher);

module.exports = router;