const { sql, poolPromise } = require('../config/db');

const getAttendance = async (req, res) => {
    try {
        const classId = parseInt(req.query.classId);
        const sectionId = parseInt(req.query.sectionId);
        const attendanceDate = req.query.date;
        const { schoolId, userId } = req.user;
        if (!classId || !sectionId || !attendanceDate) {
            return res.status(400).json({ success: false, message: 'Class, section, and date are required.' });
        }

        const pool = await poolPromise;
        const result = await pool.request()
            .input('SchoolId', sql.Int, schoolId)
            .input('TeacherId', sql.Int, userId)
            .input('ClassId', sql.Int, classId)
            .input('SectionId', sql.Int, sectionId)
            .input('AttendanceDate', sql.Date, attendanceDate)
            .query(`
                SELECT ST.StudentId, ST.AdmissionNumber, ST.RollNumber, ST.FullName, ST.FatherName,
                       A.AttendanceId, A.AttendanceStatus, A.Remarks
                FROM dbo.Students ST
                LEFT JOIN dbo.TeacherAttendance A
                    ON A.StudentId = ST.StudentId
                    AND A.SchoolId = ST.SchoolId
                    AND A.AttendanceDate = @AttendanceDate
                WHERE ST.SchoolId = @SchoolId
                  AND ST.ClassId = @ClassId
                  AND ST.SectionId = @SectionId
                  AND ST.IsActive = 1
                  AND EXISTS (
                      SELECT 1 FROM dbo.TeacherAssignments TA
                      WHERE TA.SchoolId = @SchoolId
                        AND TA.TeacherId = @TeacherId
                        AND TA.ClassId = @ClassId
                        AND TA.SectionId = @SectionId
                        AND EXISTS (
                            SELECT 1 FROM dbo.Sections AS SA
                            WHERE SA.SchoolId=TA.SchoolId AND SA.SectionId=TA.SectionId
                              AND SA.ClassId=TA.ClassId
                              AND SA.StreamId=TA.StreamId AND SA.IsActive=1
                        )
                        AND TA.IsActive = 1
                  )
                  AND EXISTS (
                      SELECT 1
                      FROM dbo.Sections S
                      INNER JOIN dbo.Classes C ON C.ClassId = S.ClassId AND C.SchoolId = S.SchoolId
                      LEFT JOIN dbo.Streams Str ON Str.StreamId = S.StreamId AND Str.SchoolId = S.SchoolId
                      WHERE S.SchoolId = @SchoolId AND S.ClassId = @ClassId
                        AND S.SectionId = @SectionId AND S.IsActive = 1 AND C.IsActive = 1
                        AND (S.StreamId IS NULL OR Str.IsActive = 1)
                  )
                ORDER BY ST.RollNumber, ST.FullName
            `);

        return res.status(200).json({ success: true, students: result.recordset });
    } catch (error) {
        console.error('Get Attendance Error:', error);
        return res.status(500).json({ success: false, message: 'Unable to load attendance.' });
    }
};

const saveAttendance = async (req, res) => {
    const entries = req.body.entries;
    const classId = Number(req.body.classId);
    const sectionId = Number(req.body.sectionId);
    const attendanceDate = req.body.date;
    const { schoolId, userId } = req.user;
    const statuses = ['PRESENT', 'ABSENT', 'ML'];

    if (!classId || !sectionId || !attendanceDate || !Array.isArray(entries) || entries.length === 0) {
        return res.status(400).json({ success: false, message: 'Class, section, date, and attendance entries are required.' });
    }
    if (entries.some((entry) => !Number.isInteger(Number(entry.studentId)) || !statuses.includes(entry.status))) {
        return res.status(400).json({ success: false, message: 'Each student must have a valid attendance status.' });
    }
    if (entries.some((entry) => entry.status === 'ML')) {
        try {
            const statusColumnCheck = await (await poolPromise).request().query(`
                SELECT CASE WHEN EXISTS (
                    SELECT 1 FROM sys.check_constraints
                    WHERE name = 'CK_TeacherAttendance_Status'
                      AND parent_object_id = OBJECT_ID('dbo.TeacherAttendance')
                      AND definition LIKE '%ML%'
                ) THEN 1 ELSE 0 END AS MlSupported
            `);
            if (!statusColumnCheck.recordset[0].MlSupported) {
                return res.status(400).json({
                    success: false,
                    message: 'Medical Leave requires migration 006. No attendance changes were saved.'
                });
            }
        } catch (error) {
            console.error('Attendance migration check error:', error);
            return res.status(500).json({ success: false, message: 'Unable to verify Medical Leave support.' });
        }
    }

    let transaction;
    try {
        const pool = await poolPromise;
        transaction = new sql.Transaction(pool);
        await transaction.begin();

        const assignment = await new sql.Request(transaction)
            .input('SchoolId', sql.Int, schoolId)
            .input('TeacherId', sql.Int, userId)
            .input('ClassId', sql.Int, classId)
            .input('SectionId', sql.Int, sectionId)
            .query(`
                SELECT TOP 1 TA.AssignmentId
                FROM dbo.TeacherAssignments TA
                WHERE TA.SchoolId = @SchoolId AND TA.TeacherId = @TeacherId
                  AND TA.ClassId = @ClassId AND TA.SectionId = @SectionId AND TA.IsActive = 1
                  AND EXISTS (
                      SELECT 1 FROM dbo.Sections AS SA
                      WHERE SA.SchoolId=@SchoolId AND SA.SectionId=@SectionId
                        AND SA.ClassId=@ClassId AND SA.StreamId=TA.StreamId
                        AND SA.IsActive=1
                  )
                  AND EXISTS (
                      SELECT 1 FROM dbo.Sections S
                      INNER JOIN dbo.Classes C ON C.ClassId = S.ClassId AND C.SchoolId = S.SchoolId
                      LEFT JOIN dbo.Streams Str ON Str.StreamId = S.StreamId AND Str.SchoolId = S.SchoolId
                      WHERE S.SchoolId = @SchoolId AND S.ClassId = @ClassId
                        AND S.SectionId = @SectionId AND S.IsActive = 1 AND C.IsActive = 1
                        AND (S.StreamId IS NULL OR Str.IsActive = 1)
                  )
            `);
        if (assignment.recordset.length === 0) {
            await transaction.rollback();
            return res.status(403).json({ success: false, message: 'You are not assigned to this class and section.' });
        }

        for (const entry of entries) {
            const studentId = Number(entry.studentId);
            const request = new sql.Request(transaction)
                .input('SchoolId', sql.Int, schoolId)
                .input('TeacherId', sql.Int, userId)
                .input('ClassId', sql.Int, classId)
                .input('SectionId', sql.Int, sectionId)
                .input('StudentId', sql.Int, studentId)
                .input('AttendanceDate', sql.Date, attendanceDate)
                .input('AttendanceStatus', sql.NVarChar(20), entry.status)
                .input('Remarks', sql.NVarChar(300), entry.remarks || null);
            await request.query(`
                IF NOT EXISTS (
                    SELECT 1 FROM dbo.Students ST
                    INNER JOIN dbo.Sections S ON S.SchoolId = ST.SchoolId
                      AND S.ClassId = ST.ClassId AND S.SectionId = ST.SectionId
                    INNER JOIN dbo.Classes C ON C.SchoolId = S.SchoolId AND C.ClassId = S.ClassId
                    LEFT JOIN dbo.Streams Str ON Str.SchoolId = S.SchoolId AND Str.StreamId = S.StreamId
                    WHERE ST.StudentId = @StudentId AND ST.SchoolId = @SchoolId
                      AND ST.ClassId = @ClassId AND ST.SectionId = @SectionId AND ST.IsActive = 1
                      AND S.IsActive = 1 AND C.IsActive = 1
                      AND (S.StreamId IS NULL OR Str.IsActive = 1)
                )
                    THROW 50001, 'Student is not in this assigned class.', 1;

                UPDATE dbo.TeacherAttendance
                SET AttendanceStatus = @AttendanceStatus,
                    Remarks = @Remarks,
                    MarkedBy = @TeacherId
                WHERE SchoolId = @SchoolId AND StudentId = @StudentId
                  AND AttendanceDate = @AttendanceDate;

                IF @@ROWCOUNT = 0
                    INSERT INTO dbo.TeacherAttendance
                    (SchoolId, ClassId, SectionId, StudentId, AttendanceDate, AttendanceStatus, Remarks, MarkedBy)
                    VALUES
                    (@SchoolId, @ClassId, @SectionId, @StudentId, @AttendanceDate, @AttendanceStatus, @Remarks, @TeacherId);
            `);
        }

        await transaction.commit();
        return res.status(200).json({ success: true, message: 'Attendance saved successfully.' });
    } catch (error) {
        if (transaction && !transaction._aborted) {
            try { await transaction.rollback(); } catch (rollbackError) {
                console.error('Attendance rollback error:', rollbackError);
            }
        }
        console.error('Save Attendance Error:', error);
        if (error.number === 50001) {
            return res.status(400).json({ success: false, message: 'A student is not in this assigned class.' });
        }
        return res.status(500).json({ success: false, message: 'Unable to save attendance.' });
    }
};

const getTasks = async (req, res) => {
    try {
        const pool = await poolPromise;
        const result = await pool.request()
            .input('SchoolId', sql.Int, req.user.schoolId)
            .input('TeacherId', sql.Int, req.user.userId)
            .query(`
                SELECT DISTINCT T.TaskId, T.TaskType, T.Title, T.Description, T.DueDate,
                       T.ClassId, T.SectionId, T.SubjectId, C.ClassName, S.SectionName,
                       S.StreamId, Str.StreamName, Sub.SubjectName
                FROM dbo.TeacherTasks T
                INNER JOIN dbo.TeacherAssignments TA
                    ON TA.SchoolId = T.SchoolId AND TA.TeacherId = @TeacherId
                    AND TA.ClassId = T.ClassId AND TA.SectionId = T.SectionId
                    AND TA.SubjectId = T.SubjectId AND TA.IsActive = 1
                INNER JOIN dbo.Classes C ON C.ClassId = T.ClassId AND C.SchoolId = T.SchoolId AND C.IsActive = 1
                INNER JOIN dbo.Sections S ON S.SectionId = T.SectionId AND S.SchoolId = T.SchoolId AND S.IsActive = 1
                LEFT JOIN dbo.Streams Str ON Str.StreamId = S.StreamId AND Str.SchoolId = S.SchoolId
                INNER JOIN dbo.Subjects Sub ON Sub.SubjectId = T.SubjectId AND Sub.SchoolId = T.SchoolId AND Sub.IsActive = 1
                  AND Sub.ClassId = T.ClassId AND Sub.StreamId = S.StreamId
                WHERE T.SchoolId = @SchoolId
                  AND T.TeacherId = @TeacherId
                  AND TA.StreamId = S.StreamId
                  AND T.IsActive = 1
                  AND (S.StreamId IS NULL OR Str.IsActive = 1)
                ORDER BY T.DueDate, T.TaskId DESC
            `);
        return res.status(200).json({ success: true, tasks: result.recordset });
    } catch (error) {
        console.error('Get Teacher Tasks Error:', error);
        return res.status(500).json({ success: false, message: 'Unable to load classwork.' });
    }
};

const updateAssignedStudent = async (req, res) => {
    try {
        const studentId = parseInt(req.params.studentId);
        const { fullName, dateOfBirth, gender, email, phone, guardianName, guardianPhone } = req.body;
        if (!studentId || !fullName || !fullName.trim()) {
            return res.status(400).json({ success: false, message: 'A valid student and full name are required.' });
        }

        const result = await (await poolPromise).request()
            .input('StudentId', sql.Int, studentId)
            .input('SchoolId', sql.Int, req.user.schoolId)
            .input('TeacherId', sql.Int, req.user.userId)
            .input('FullName', sql.NVarChar(200), fullName.trim())
            .input('DateOfBirth', sql.Date, dateOfBirth || null)
            .input('Gender', sql.NVarChar(20), gender || null)
            .input('Email', sql.NVarChar(150), email || null)
            .input('Phone', sql.NVarChar(15), phone || null)
            .input('GuardianName', sql.NVarChar(200), guardianName || null)
            .input('GuardianPhone', sql.NVarChar(15), guardianPhone || null)
            .query(`
                UPDATE ST
                SET FullName = @FullName,
                    DateOfBirth = @DateOfBirth,
                    Gender = @Gender,
                    Email = @Email,
                    Phone = @Phone,
                    GuardianName = @GuardianName,
                    GuardianPhone = @GuardianPhone
                FROM dbo.Students ST
                WHERE ST.StudentId = @StudentId
                  AND ST.SchoolId = @SchoolId
                  AND ST.IsActive = 1
                  AND EXISTS (
                      SELECT 1 FROM dbo.TeacherAssignments TA
                      WHERE TA.SchoolId = ST.SchoolId
                        AND TA.TeacherId = @TeacherId
                        AND TA.ClassId = ST.ClassId
                        AND TA.SectionId = ST.SectionId
                        AND TA.IsActive = 1
                        AND EXISTS (
                            SELECT 1
                            FROM dbo.Sections S
                            INNER JOIN dbo.Classes C ON C.ClassId = S.ClassId AND C.SchoolId = S.SchoolId
                            LEFT JOIN dbo.Streams Str ON Str.StreamId = S.StreamId AND Str.SchoolId = S.SchoolId
                            WHERE S.SchoolId = TA.SchoolId AND S.ClassId = TA.ClassId
                              AND S.SectionId = TA.SectionId AND S.IsActive = 1 AND C.IsActive = 1
                              AND (S.StreamId IS NULL OR Str.IsActive = 1)
                        )
                  );
                SELECT @@ROWCOUNT AS AffectedRows;
            `);

        if (result.recordset[0].AffectedRows === 0) {
            return res.status(404).json({ success: false, message: 'Student not found in your assigned classes.' });
        }
        return res.status(200).json({ success: true, message: 'Student profile updated.' });
    } catch (error) {
        console.error('Update Assigned Student Error:', error);
        return res.status(500).json({ success: false, message: 'Unable to update student profile.' });
    }
};

const createTask = async (req, res) => {
    try {
        const { classId, sectionId, subjectId, taskType, title, description, dueDate } = req.body;
        const { schoolId, userId } = req.user;
        if (!classId || !sectionId || !subjectId || !title || !['HOMEWORK', 'CLASSWORK'].includes(taskType)) {
            return res.status(400).json({ success: false, message: 'Class, section, subject, title, and valid task type are required.' });
        }

        const pool = await poolPromise;
        const result = await pool.request()
            .input('SchoolId', sql.Int, schoolId)
            .input('TeacherId', sql.Int, userId)
            .input('ClassId', sql.Int, classId)
            .input('SectionId', sql.Int, sectionId)
            .input('SubjectId', sql.Int, subjectId)
            .input('TaskType', sql.NVarChar(20), taskType)
            .input('Title', sql.NVarChar(200), title.trim())
            .input('Description', sql.NVarChar(1000), description || null)
            .input('DueDate', sql.Date, dueDate || null)
            .query(`
                IF NOT EXISTS (
                    SELECT 1 FROM dbo.TeacherAssignments TA
                    WHERE TA.SchoolId = @SchoolId AND TA.TeacherId = @TeacherId
                      AND TA.ClassId = @ClassId AND TA.SectionId = @SectionId
                      AND TA.SubjectId = @SubjectId AND TA.StreamId IS NOT NULL
                      AND EXISTS (
                          SELECT 1 FROM dbo.Subjects Sub
                          WHERE Sub.SchoolId=@SchoolId AND Sub.SubjectId=@SubjectId
                            AND Sub.ClassId=@ClassId AND Sub.StreamId=TA.StreamId
                            AND Sub.IsActive=1
                      )
                      AND TA.IsActive = 1
                )
                    THROW 50002, 'Teacher assignment not found.', 1;

                INSERT INTO dbo.TeacherTasks
                (SchoolId, TeacherId, ClassId, SectionId, SubjectId, TaskType, Title, Description, DueDate)
                OUTPUT INSERTED.*
                VALUES
                (@SchoolId, @TeacherId, @ClassId, @SectionId, @SubjectId, @TaskType, @Title, @Description, @DueDate);
            `);
        return res.status(201).json({ success: true, message: 'Classwork created successfully.', task: result.recordset[0] });
    } catch (error) {
        console.error('Create Teacher Task Error:', error);
        if (error.number === 50002) {
            return res.status(403).json({ success: false, message: 'You are not assigned to this class, section, and subject.' });
        }
        return res.status(500).json({ success: false, message: 'Unable to create classwork.' });
    }
};

const deactivateTask = async (req, res) => {
    try {
        const taskId = parseInt(req.params.taskId);
        const result = await (await poolPromise).request()
            .input('TaskId', sql.Int, taskId)
            .input('SchoolId', sql.Int, req.user.schoolId)
            .input('TeacherId', sql.Int, req.user.userId)
            .query(`
                UPDATE dbo.TeacherTasks SET IsActive = 0
                WHERE TaskId = @TaskId AND SchoolId = @SchoolId AND TeacherId = @TeacherId;
                SELECT @@ROWCOUNT AS AffectedRows;
            `);
        if (result.recordset[0].AffectedRows === 0) {
            return res.status(404).json({ success: false, message: 'Classwork not found.' });
        }
        return res.status(200).json({ success: true, message: 'Classwork removed successfully.' });
    } catch (error) {
        console.error('Deactivate Teacher Task Error:', error);
        return res.status(500).json({ success: false, message: 'Unable to remove classwork.' });
    }
};

module.exports = { getAttendance, saveAttendance, getTasks, createTask, deactivateTask, updateAssignedStudent };
