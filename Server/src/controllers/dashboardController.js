const { sql, poolPromise } = require('../config/db');

const getSuperAdminDashboard = async (req, res) => {
    try {
        const pool = await poolPromise;
        const result = await pool.request().query(`
            SELECT
                (SELECT COUNT(*) FROM dbo.Schools WHERE IsActive = 1) AS TotalSchools,
                (SELECT COUNT(*) FROM dbo.Users U
                    INNER JOIN dbo.UserRoles UR ON UR.UserId = U.UserId
                    INNER JOIN dbo.Roles R ON R.RoleId = UR.RoleId
                    WHERE R.RoleName = 'SCHOOL_ADMIN' AND U.IsActive = 1) AS TotalSchoolAdmins,
                (SELECT COUNT(*) FROM dbo.Users U
                    INNER JOIN dbo.UserRoles UR ON UR.UserId = U.UserId
                    INNER JOIN dbo.Roles R ON R.RoleId = UR.RoleId
                    WHERE R.RoleName = 'TEACHER' AND U.IsActive = 1) AS TotalTeachers,
                (SELECT COUNT(*) FROM dbo.Students WHERE IsActive = 1) AS TotalStudents,
                (SELECT COUNT(*) FROM dbo.Classes WHERE IsActive = 1) AS TotalClasses,
                (SELECT COUNT(*) FROM dbo.Examinations WHERE IsActive = 1) AS TotalExaminations
        `);

        return res.status(200).json({ success: true, data: result.recordset[0] });
    } catch (error) {
        console.error('Super Admin Dashboard Error:', error);
        return res.status(500).json({ success: false, message: 'Unable to load dashboard statistics.' });
    }
};

const getSchoolAdminDashboard = async (req, res) => {
    try {
        const pool = await poolPromise;
        const schoolId = req.user.schoolId;
        if (!schoolId) {
            return res.status(403).json({ success: false, message: 'School not assigned to this account.' });
        }

        const result = await pool.request()
            .input('SchoolId', sql.Int, schoolId)
            .query(`
                SELECT
                    (SELECT COUNT(*) FROM dbo.Students WHERE SchoolId = @SchoolId AND IsActive = 1) AS TotalStudents,
                    (SELECT COUNT(*) FROM dbo.Users U
                        INNER JOIN dbo.UserRoles UR ON UR.UserId = U.UserId
                        INNER JOIN dbo.Roles R ON R.RoleId = UR.RoleId
                        WHERE U.SchoolId = @SchoolId AND R.RoleName = 'TEACHER' AND U.IsActive = 1) AS TotalTeachers,
                    (SELECT COUNT(*) FROM dbo.Classes WHERE SchoolId = @SchoolId AND IsActive = 1) AS TotalClasses,
                    (SELECT COUNT(*) FROM dbo.Sections WHERE SchoolId = @SchoolId AND IsActive = 1) AS TotalSections,
                    (SELECT COUNT(*) FROM dbo.Subjects WHERE SchoolId = @SchoolId AND IsActive = 1) AS TotalSubjects,
                    (SELECT COUNT(*) FROM dbo.Examinations WHERE SchoolId = @SchoolId AND IsActive = 1) AS TotalExaminations
            `);

        return res.status(200).json({ success: true, data: result.recordset[0] });
    } catch (error) {
        console.error('School Admin Dashboard Error:', error);
        return res.status(500).json({ success: false, message: 'Unable to load dashboard statistics.' });
    }
};

const getTeacherDashboard = async (req, res) => {
    try {
        const pool = await poolPromise;
        const schoolId = req.user.schoolId;
        const teacherId = req.user.userId;
        if (!schoolId) {
            return res.status(403).json({ success: false, message: 'School not assigned to this account.' });
        }

        const result = await pool.request()
            .input('SchoolId', sql.Int, schoolId)
            .input('TeacherId', sql.Int, teacherId)
            .query(`
                SELECT
                    (SELECT COUNT(DISTINCT TA.ClassId) FROM dbo.TeacherAssignments TA
                        INNER JOIN dbo.Classes C ON C.ClassId = TA.ClassId AND C.SchoolId = TA.SchoolId AND C.IsActive = 1
                        INNER JOIN dbo.Sections S ON S.SectionId = TA.SectionId AND S.ClassId = TA.ClassId AND S.SchoolId = TA.SchoolId AND S.IsActive = 1
                        INNER JOIN dbo.Subjects SU ON SU.SubjectId = TA.SubjectId AND SU.ClassId = TA.ClassId AND SU.SchoolId = TA.SchoolId AND SU.IsActive = 1
                        WHERE TA.SchoolId = @SchoolId AND TA.TeacherId = @TeacherId AND TA.IsActive = 1) AS AssignedClasses,
                    (SELECT COUNT(DISTINCT TA.SubjectId) FROM dbo.TeacherAssignments TA
                        INNER JOIN dbo.Classes C ON C.ClassId = TA.ClassId AND C.SchoolId = TA.SchoolId AND C.IsActive = 1
                        INNER JOIN dbo.Sections S ON S.SectionId = TA.SectionId AND S.ClassId = TA.ClassId AND S.SchoolId = TA.SchoolId AND S.IsActive = 1
                        INNER JOIN dbo.Subjects SU ON SU.SubjectId = TA.SubjectId AND SU.ClassId = TA.ClassId AND SU.SchoolId = TA.SchoolId AND SU.IsActive = 1
                        WHERE TA.SchoolId = @SchoolId AND TA.TeacherId = @TeacherId AND TA.IsActive = 1) AS AssignedSubjects,
                    (SELECT COUNT(DISTINCT ST.StudentId) FROM dbo.TeacherAssignments TA
                        INNER JOIN dbo.Students ST ON ST.SchoolId = TA.SchoolId
                            AND ST.ClassId = TA.ClassId AND ST.SectionId = TA.SectionId
                        INNER JOIN dbo.Classes C ON C.ClassId = TA.ClassId AND C.SchoolId = TA.SchoolId AND C.IsActive = 1
                        INNER JOIN dbo.Sections S ON S.SectionId = TA.SectionId AND S.ClassId = TA.ClassId AND S.SchoolId = TA.SchoolId AND S.IsActive = 1
                        INNER JOIN dbo.Subjects SU ON SU.SubjectId = TA.SubjectId AND SU.ClassId = TA.ClassId AND SU.SchoolId = TA.SchoolId AND SU.IsActive = 1
                        WHERE TA.SchoolId = @SchoolId AND TA.TeacherId = @TeacherId
                            AND TA.IsActive = 1 AND ST.IsActive = 1) AS TotalStudents,
                    (SELECT COUNT(DISTINCT ES.ScheduleId) FROM dbo.ExaminationSchedules ES
                        INNER JOIN dbo.Examinations E ON E.ExamId = ES.ExamId AND E.SchoolId = ES.SchoolId AND E.IsActive = 1
                        INNER JOIN dbo.Classes C ON C.ClassId = ES.ClassId AND C.SchoolId = ES.SchoolId AND C.IsActive = 1
                        INNER JOIN dbo.Sections S ON S.SectionId = ES.SectionId AND S.ClassId = ES.ClassId AND S.SchoolId = ES.SchoolId AND S.IsActive = 1
                        INNER JOIN dbo.Subjects SU ON SU.SubjectId = ES.SubjectId AND SU.ClassId = ES.ClassId AND SU.SchoolId = ES.SchoolId AND SU.IsActive = 1
                        INNER JOIN dbo.TeacherAssignments TA ON TA.SchoolId = ES.SchoolId
                            AND TA.ClassId = ES.ClassId AND TA.SectionId = ES.SectionId
                            AND TA.SubjectId = ES.SubjectId AND TA.TeacherId = @TeacherId AND TA.IsActive = 1
                        WHERE ES.SchoolId = @SchoolId
                            AND ES.IsActive = 1 AND ES.ExamDate >= CAST(GETDATE() AS DATE)) AS UpcomingExaminations
            `);

        return res.status(200).json({ success: true, data: result.recordset[0] });
    } catch (error) {
        console.error('Teacher Dashboard Error:', error);
        return res.status(500).json({ success: false, message: 'Unable to load dashboard statistics.' });
    }
};

module.exports = { getSuperAdminDashboard, getSchoolAdminDashboard, getTeacherDashboard };
