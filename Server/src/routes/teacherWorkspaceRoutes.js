const express = require('express');
const router = express.Router();
const verifyToken = require('../middleware/authMiddleware');
const authorizeRole = require('../middleware/roleMiddleware');
const {
    getAttendance,
    saveAttendance,
    getTasks,
    createTask,
    deactivateTask,
    updateAssignedStudent
} = require('../controllers/teacherWorkspaceController');

router.use(verifyToken, authorizeRole('TEACHER'));
router.get('/attendance', getAttendance);
router.put('/attendance', saveAttendance);
router.get('/tasks', getTasks);
router.post('/tasks', createTask);
router.patch('/tasks/:taskId/deactivate', deactivateTask);
router.patch('/students/:studentId', updateAssignedStudent);

module.exports = router;
