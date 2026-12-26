const express = require('express');
const router = express.Router();
const verifyToken = require('../middleware/authMiddleware');
const authorizeRole = require('../middleware/roleMiddleware');
const {
    getSuperAdminDashboard,
    getSchoolAdminDashboard,
    getTeacherDashboard
} = require('../controllers/dashboardController');

router.get('/super-admin', verifyToken, authorizeRole('SUPER_ADMIN'), getSuperAdminDashboard);
router.get('/school-admin', verifyToken, authorizeRole('SCHOOL_ADMIN'), getSchoolAdminDashboard);
router.get('/teacher', verifyToken, authorizeRole('TEACHER'), getTeacherDashboard);

module.exports = router;
