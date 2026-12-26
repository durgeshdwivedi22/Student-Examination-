const express = require('express');

const router = express.Router();

const verifyToken = require('../middleware/authMiddleware');

const authorizeRole = require('../middleware/roleMiddleware');

const {
    createSchoolAdmin,
    getSchoolAdmins,
    updateSchoolAdmin,
    deactivateSchoolAdmin,
    activateSchoolAdmin
} = require('../controllers/schoolAdminController');

// Only Super Admin can create School Admin

router.post(
    '/create',
    verifyToken,
    authorizeRole('SUPER_ADMIN'),
    createSchoolAdmin
);

router.get(
    '/',
    verifyToken,
    authorizeRole('SUPER_ADMIN'),
    getSchoolAdmins
);

router.put('/:adminId', verifyToken, authorizeRole('SUPER_ADMIN'), updateSchoolAdmin);
router.patch('/:adminId/deactivate', verifyToken, authorizeRole('SUPER_ADMIN'), deactivateSchoolAdmin);
router.patch('/:adminId/activate', verifyToken, authorizeRole('SUPER_ADMIN'), activateSchoolAdmin);

module.exports = router;