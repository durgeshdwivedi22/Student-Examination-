const express = require('express');
const cors = require('cors');

const authRoutes = require('./routes/authRoutes');
const schoolRoutes = require('./routes/schoolRoutes');
const schoolAdminRoutes = require('./routes/schoolAdminRoutes');
const classRoutes = require('./routes/classRoutes');
const streamRoutes = require('./routes/streamRoutes');
const sectionRoutes = require('./routes/sectionRoutes');
const subjectRoutes = require('./routes/subjectRoutes');
const teacherRoutes = require('./routes/teacherRoutes');
const teacherAssignmentRoutes = require('./routes/teacherAssignmentRoutes');
const studentRoutes = require('./routes/studentRoutes');
const examinationRoutes = require('./routes/examinationRoutes');
const examTypeRoutes = require('./routes/examTypeRoutes');
const examinationScheduleRoutes = require('./routes/examinationScheduleRoutes');
const studentMarksRoutes = require('./routes/studentMarksRoutes');
const resultRoutes = require('./routes/resultRoutes');
const dashboardRoutes = require('./routes/dashboardRoutes');
const teacherWorkspaceRoutes = require('./routes/teacherWorkspaceRoutes');
const contactRoutes = require('./routes/contactRoutes');
const verifyToken = require('./middleware/authMiddleware');
const authorizeRole = require('./middleware/roleMiddleware');

const app = express();

app.use(cors({
    origin: process.env.CLIENT_ORIGIN || 'http://localhost:5173'
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use('/api/auth', authRoutes);
app.use('/api/schools', schoolRoutes);
app.use('/api/school-admin', schoolAdminRoutes);
app.use('/api/classes', classRoutes);
app.use('/api/streams', streamRoutes);
app.use('/api/sections', sectionRoutes);
app.use('/api/subjects', subjectRoutes);
app.use('/api/teachers', teacherRoutes);
app.use('/api/teacher-assignments', teacherAssignmentRoutes);
app.use('/api/students', studentRoutes);
app.use('/api/examinations', examinationRoutes);
app.use('/api/exam-types', examTypeRoutes);
app.use('/api/examination-schedules', examinationScheduleRoutes);
app.use('/api/student-marks', studentMarksRoutes);
app.use('/api/results', resultRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/teacher-workspace', teacherWorkspaceRoutes);
app.use('/api/contact', contactRoutes);

app.get(
    '/api/school-admin/dashboard',
    verifyToken,
    authorizeRole('SCHOOL_ADMIN'),
    (req, res) => {
        res.json({
            success: true,
            message: 'Welcome to School Admin Dashboard',
            user: {
                userId: req.user.userId,
                email: req.user.email,
                role: req.user.role,
                schoolId: req.user.schoolId
            }
        });
    }
);

app.get('/', (req, res) => {
    res.send('Backend Server Running Successfully!');
});

module.exports = app;
