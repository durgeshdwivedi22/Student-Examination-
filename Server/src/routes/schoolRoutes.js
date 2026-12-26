const express = require('express');

const router = express.Router();

const verifyToken = require('../middleware/authMiddleware');

const authorizeRole = require('../middleware/roleMiddleware');

const {
    createSchool,
    getSchools,
    getSchoolById,
    updateSchool,
    deactivateSchool,
    activateSchool
} = require('../controllers/schoolController');

// Create School
router.post(
    '/',
    verifyToken,
    authorizeRole('SUPER_ADMIN'),
    createSchool
);

// Get All Schools
router.get(
    '/',
    verifyToken,
    authorizeRole('SUPER_ADMIN'),
    getSchools
);

router.get('/:schoolId', verifyToken, authorizeRole('SUPER_ADMIN'), getSchoolById);
router.put('/:schoolId', verifyToken, authorizeRole('SUPER_ADMIN'), updateSchool);
router.patch('/:schoolId/deactivate', verifyToken, authorizeRole('SUPER_ADMIN'), deactivateSchool);
router.patch('/:schoolId/activate', verifyToken, authorizeRole('SUPER_ADMIN'), activateSchool);

module.exports = router;