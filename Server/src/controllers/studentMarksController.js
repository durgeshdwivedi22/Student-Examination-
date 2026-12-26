const { sql, poolPromise } = require('../config/db');

const getTeacherSchedules = async (req, res) => {
    try {
        const pool = await poolPromise;
        const { userId, schoolId } = req.user;
        const result = await pool.request()
            .input('TeacherId', sql.Int, userId)
            .input('SchoolId', sql.Int, schoolId)
            .query(`
                SELECT DISTINCT
                    ES.ScheduleId,
                    ES.ClassId,
                    ES.SectionId,
                    ES.SubjectId,
                    E.ExamName,
                    C.ClassName,
                    S.SectionName,
                    S.StreamId,
                    Str.StreamName,
                    SU.SubjectName,
                    ES.ExamDate,
                    SU.MaximumMarks,
                    ES.PassingMarks
                FROM dbo.ExaminationSchedules ES
                INNER JOIN dbo.Examinations E
                    ON E.ExamId = ES.ExamId AND E.SchoolId = ES.SchoolId AND E.IsActive = 1
                INNER JOIN dbo.Classes C
                    ON C.ClassId = ES.ClassId AND C.SchoolId = ES.SchoolId AND C.IsActive = 1
                INNER JOIN dbo.Sections S
                    ON S.SectionId = ES.SectionId AND S.ClassId = ES.ClassId
                    AND S.SchoolId = ES.SchoolId AND S.IsActive = 1
                LEFT JOIN dbo.Streams Str
                    ON Str.StreamId = S.StreamId AND Str.SchoolId = S.SchoolId
                INNER JOIN dbo.Subjects SU
                    ON SU.SubjectId = ES.SubjectId AND SU.ClassId = ES.ClassId
                    AND SU.SchoolId = ES.SchoolId AND SU.IsActive = 1
                    AND SU.StreamId = S.StreamId
                INNER JOIN dbo.TeacherAssignments TA
                    ON TA.SchoolId = ES.SchoolId
                    AND TA.TeacherId = @TeacherId
                    AND TA.ClassId = ES.ClassId
                    AND TA.SectionId = ES.SectionId
                    AND TA.SubjectId = ES.SubjectId
                    AND TA.StreamId = S.StreamId
                    AND TA.IsActive = 1
                WHERE ES.SchoolId = @SchoolId
                  AND ES.IsActive = 1
                  AND C.IsActive = 1
                  AND SU.IsActive = 1
                  AND (S.StreamId IS NULL OR Str.IsActive = 1)
                ORDER BY ES.ExamDate, ES.ScheduleId
            `);
        return res.status(200).json({ success: true, schedules: result.recordset });
    } catch (error) {
        console.error('Get Teacher Schedules Error:', error);
        return res.status(500).json({ success: false, message: 'Unable to load assigned examinations.' });
    }
};

// GET STUDENTS FOR EXAM SCHEDULE
const getStudentsForSchedule = async (req, res) => {

    try {

        const { scheduleId } = req.params;
        const { userId, schoolId } = req.user;

        const pool = await poolPromise;

        // Verify teacher is assigned to this schedule
        const result = await pool.request()
            .input('ScheduleId', sql.Int, scheduleId)
            .input('SchoolId', sql.Int, schoolId)
            .input('TeacherId', sql.Int, userId)
            .query(`
                SELECT
                    ES.ScheduleId,
                    SU.MaximumMarks,
                    ES.PassingMarks,
                    E.ExamName,
                    C.ClassName,
                    S.SectionName,
                    S.StreamId,
                    Str.StreamName,
                    SU.SubjectName

                FROM dbo.ExaminationSchedules ES

                INNER JOIN dbo.Examinations E
                    ON E.ExamId = ES.ExamId AND E.SchoolId = ES.SchoolId AND E.IsActive = 1

                INNER JOIN dbo.Classes C
                    ON C.ClassId = ES.ClassId AND C.SchoolId = ES.SchoolId AND C.IsActive = 1

                INNER JOIN dbo.Sections S
                    ON S.SectionId = ES.SectionId
                    AND S.ClassId = ES.ClassId
                    AND S.SchoolId = ES.SchoolId
                    AND S.IsActive = 1

                LEFT JOIN dbo.Streams Str
                    ON Str.StreamId = S.StreamId AND Str.SchoolId = S.SchoolId

                INNER JOIN dbo.Subjects SU
                    ON SU.SubjectId = ES.SubjectId AND SU.SchoolId = ES.SchoolId AND SU.IsActive = 1
                    AND SU.ClassId = ES.ClassId AND SU.StreamId = S.StreamId

                INNER JOIN dbo.TeacherAssignments TA
                    ON TA.SchoolId = ES.SchoolId
                    AND TA.TeacherId = @TeacherId
                    AND TA.ClassId = ES.ClassId
                    AND TA.SectionId = ES.SectionId
                    AND TA.SubjectId = ES.SubjectId
                    AND TA.StreamId = S.StreamId
                    AND TA.IsActive = 1

                WHERE ES.ScheduleId = @ScheduleId
                AND ES.SchoolId = @SchoolId
                AND ES.IsActive = 1
                AND E.IsActive = 1
                AND C.IsActive = 1
                AND SU.IsActive = 1
                AND (S.StreamId IS NULL OR Str.IsActive = 1)
            `);

        if (result.recordset.length === 0) {
            return res.status(403).json({
                success: false,
                message: "Schedule not found or you are not assigned to this subject"
            });
        }

        const schedule = result.recordset[0];

        // Get students
        const statusColumn = await pool.request().query(
            "SELECT COL_LENGTH('dbo.StudentMarks', 'StudentStatus') AS StudentStatusColumn"
        );
        const hasStudentStatus = statusColumn.recordset[0].StudentStatusColumn !== null;
        const statusSelect = hasStudentStatus
            ? 'SM.StudentStatus'
            : "CASE WHEN SM.IsAbsent = 1 THEN 'A' ELSE 'P' END AS StudentStatus";
        const students = await pool.request()
            .input('ScheduleId', sql.Int, scheduleId)
            .input('SchoolId', sql.Int, schoolId)
            .query(`
                SELECT
                    ST.StudentId,
                    ST.AdmissionNumber,
                    ST.RollNumber,
                    ST.FullName,
                    ST.FatherName,
                    ST.GuardianName,
                    SM.MarkId,
                    SM.ObtainedMarks,
                    SM.IsAbsent,
                    ${statusSelect},
                    SM.Remarks

                FROM dbo.Students ST

                LEFT JOIN dbo.StudentMarks SM
                    ON SM.StudentId = ST.StudentId
                    AND SM.ScheduleId = @ScheduleId

                WHERE ST.SchoolId = @SchoolId
                AND ST.ClassId = (
                    SELECT ClassId
                    FROM dbo.ExaminationSchedules
                    WHERE ScheduleId = @ScheduleId
                    AND SchoolId = @SchoolId
                )
                AND ST.SectionId = (
                    SELECT SectionId
                    FROM dbo.ExaminationSchedules
                    WHERE ScheduleId = @ScheduleId
                    AND SchoolId = @SchoolId
                )
                AND ST.IsActive = 1

                ORDER BY ST.RollNumber
            `);

        return res.status(200).json({
            success: true,
            schedule,
            students: students.recordset
        });

    } catch (error) {

        console.error("Get Students For Schedule Error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal Server Error"
        });

    }
};


// ENTER STUDENT MARKS
const enterMarks = async (req, res) => {

    try {

        const {
            scheduleId,
            studentId,
            obtainedMarks,
            isAbsent,
            remarks
        } = req.body;

        const { userId, schoolId } = req.user;

        if (
            !scheduleId ||
            !studentId ||
            obtainedMarks === undefined ||
            obtainedMarks === null
        ) {
            return res.status(400).json({
                success: false,
                message: "Schedule, student and obtained marks are required"
            });
        }

        const marks = Number(obtainedMarks);
        const absent = isAbsent === true;

        if (
            !Number.isFinite(marks) ||
            marks < 0 ||
            (absent && marks !== 0)
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid marks. Absent students must have zero marks."
            });
        }

        const pool = await poolPromise;

        // Verify schedule, student and teacher assignment
        const validation = await pool.request()
            .input('ScheduleId', sql.Int, scheduleId)
            .input('StudentId', sql.Int, studentId)
            .input('SchoolId', sql.Int, schoolId)
            .input('TeacherId', sql.Int, userId)
            .query(`
                SELECT SU.MaximumMarks

                FROM dbo.ExaminationSchedules ES

                INNER JOIN dbo.Students ST
                    ON ST.StudentId = @StudentId
                    AND ST.SchoolId = ES.SchoolId
                    AND ST.ClassId = ES.ClassId
                    AND ST.SectionId = ES.SectionId

                INNER JOIN dbo.Examinations E
                    ON E.ExamId = ES.ExamId
                    AND E.SchoolId = ES.SchoolId
                    AND E.IsActive = 1

                INNER JOIN dbo.Subjects SU
                    ON SU.SchoolId=ES.SchoolId AND SU.SubjectId=ES.SubjectId
                INNER JOIN dbo.TeacherAssignments TA
                    ON TA.SchoolId = ES.SchoolId
                    AND TA.TeacherId = @TeacherId
                    AND TA.ClassId = ES.ClassId
                    AND TA.SectionId = ES.SectionId
                    AND TA.SubjectId = ES.SubjectId
                    AND TA.IsActive = 1
                INNER JOIN dbo.Sections S
                    ON S.SchoolId = ES.SchoolId
                    AND S.ClassId = ES.ClassId
                    AND S.SectionId = ES.SectionId
                    AND S.IsActive = 1
                LEFT JOIN dbo.Streams Str
                    ON Str.StreamId = S.StreamId AND Str.SchoolId = S.SchoolId

                WHERE ES.ScheduleId = @ScheduleId
                AND ES.SchoolId = @SchoolId
                AND ES.IsActive = 1
                AND (S.StreamId IS NULL OR Str.IsActive = 1)
                AND ST.IsActive = 1
            `);

        if (validation.recordset.length === 0) {
            return res.status(403).json({
                success: false,
                message: "Invalid schedule, student or teacher assignment"
            });
        }

        const maximumMarks = Number(
            validation.recordset[0].MaximumMarks
        );

        if (marks > maximumMarks) {
            return res.status(400).json({
                success: false,
                message: `Obtained marks cannot exceed ${maximumMarks}`
            });
        }

        // Insert or update marks
        const existing = await pool.request()
            .input('SchoolId', sql.Int, schoolId)
            .input('ScheduleId', sql.Int, scheduleId)
            .input('StudentId', sql.Int, studentId)
            .query(`
                SELECT MarkId
                FROM dbo.StudentMarks
                WHERE SchoolId = @SchoolId
                  AND ScheduleId = @ScheduleId
                  AND StudentId = @StudentId
            `);

        let result;
        if (existing.recordset.length > 0) {
            result = await pool.request()
                .input('MarkId', sql.Int, existing.recordset[0].MarkId)
                .input('ObtainedMarks', sql.Decimal(6, 2), marks)
                .input('IsAbsent', sql.Bit, absent)
                .input('Remarks', sql.NVarChar(300), remarks || null)
                .query(`
                    UPDATE dbo.StudentMarks
                    SET ObtainedMarks = @ObtainedMarks,
                        IsAbsent = @IsAbsent,
                        Remarks = @Remarks,
                        EnteredAt = SYSDATETIME()
                    WHERE MarkId = @MarkId;
                    SELECT * FROM dbo.StudentMarks WHERE MarkId = @MarkId;
                `);
        } else {
            result = await pool.request()
            .input('SchoolId', sql.Int, schoolId)
            .input('ScheduleId', sql.Int, scheduleId)
            .input('StudentId', sql.Int, studentId)
            .input('ObtainedMarks', sql.Decimal(6, 2), marks)
            .input('IsAbsent', sql.Bit, absent)
            .input('Remarks', sql.NVarChar(300), remarks || null)
            .input('EnteredBy', sql.Int, userId)
            .query(`
                INSERT INTO dbo.StudentMarks
                (
                    SchoolId,
                    ScheduleId,
                    StudentId,
                    ObtainedMarks,
                    IsAbsent,
                    Remarks,
                    EnteredBy
                )

                OUTPUT INSERTED.*

                VALUES
                (
                    @SchoolId,
                    @ScheduleId,
                    @StudentId,
                    @ObtainedMarks,
                    @IsAbsent,
                    @Remarks,
                    @EnteredBy
                )
            `);
        }

        return res.status(201).json({
            success: true,
            message: "Student marks entered successfully",
            marks: result.recordset[0]
        });

    } catch (error) {

        console.error("Enter Student Marks Error:", error);

        if (error.number === 2601 || error.number === 2627) {
            return res.status(409).json({
                success: false,
                message: "Marks have already been entered for this student"
            });
        }

        return res.status(500).json({
            success: false,
            message: "Internal Server Error"
        });

    }
};

const deleteMarks = async (req, res) => {
    try {
        const markId = parseInt(req.params.markId);
        const { userId, schoolId } = req.user;
        if (!markId) return res.status(400).json({ success: false, message: 'Invalid mark ID.' });

        const pool = await poolPromise;
        const result = await pool.request()
            .input('MarkId', sql.Int, markId)
            .input('TeacherId', sql.Int, userId)
            .input('SchoolId', sql.Int, schoolId)
            .query(`
                DELETE SM
                FROM dbo.StudentMarks SM
                INNER JOIN dbo.ExaminationSchedules ES ON ES.ScheduleId = SM.ScheduleId
                INNER JOIN dbo.TeacherAssignments TA
                    ON TA.SchoolId = ES.SchoolId
                    AND TA.TeacherId = @TeacherId
                    AND TA.ClassId = ES.ClassId
                    AND TA.SectionId = ES.SectionId
                    AND TA.SubjectId = ES.SubjectId
                    AND TA.IsActive = 1
                WHERE SM.MarkId = @MarkId
                  AND SM.SchoolId = @SchoolId
                  AND ES.SchoolId = @SchoolId;
                SELECT @@ROWCOUNT AS AffectedRows;
            `);

        if (result.recordset[0].AffectedRows === 0) {
            return res.status(404).json({ success: false, message: 'Marks not found or removal is not allowed.' });
        }
        return res.status(200).json({ success: true, message: 'Student marks removed successfully.' });
    } catch (error) {
        console.error('Delete Student Marks Error:', error);
        return res.status(500).json({ success: false, message: 'Unable to remove student marks.' });
    }
};

const enterMarksBulk = async (req, res) => {
    const { scheduleId, entries } = req.body;
    const { userId, schoolId } = req.user;

    if (!Number.isInteger(Number(scheduleId)) || !Array.isArray(entries) || entries.length === 0) {
        return res.status(400).json({ success: false, message: 'Schedule and at least one marks entry are required.' });
    }

    const pool = await poolPromise;
    let transaction;

    try {
        const scheduleResult = await pool.request()
            .input('ScheduleId', sql.Int, Number(scheduleId))
            .input('SchoolId', sql.Int, schoolId)
            .input('TeacherId', sql.Int, userId)
            .query(`
                SELECT SU.MaximumMarks
                FROM dbo.ExaminationSchedules ES
                INNER JOIN dbo.Subjects SU
                    ON SU.SchoolId=ES.SchoolId AND SU.SubjectId=ES.SubjectId
                INNER JOIN dbo.TeacherAssignments TA
                    ON TA.SchoolId = ES.SchoolId
                    AND TA.TeacherId = @TeacherId
                    AND TA.ClassId = ES.ClassId
                    AND TA.SectionId = ES.SectionId
                    AND TA.SubjectId = ES.SubjectId
                    AND TA.IsActive = 1
                WHERE ES.ScheduleId = @ScheduleId
                  AND ES.SchoolId = @SchoolId
                  AND ES.IsActive = 1
            `);

        if (scheduleResult.recordset.length === 0) {
            return res.status(403).json({ success: false, message: 'Schedule not found or you are not assigned to this examination.' });
        }

        const maximumMarks = Number(scheduleResult.recordset[0].MaximumMarks);
        const statusColumn = await pool.request().query(
            "SELECT COL_LENGTH('dbo.StudentMarks', 'StudentStatus') AS StudentStatusColumn"
        );
        const hasStudentStatus = statusColumn.recordset[0].StudentStatusColumn !== null;
        if (!hasStudentStatus && entries.some((entry) => entry.status === 'ML')) {
            throw Object.assign(
                new Error('Medical Leave marks require migration 006. No marks or statuses were changed.'),
                { validation: true }
            );
        }
        for (const entry of entries) {
            const studentId = Number(entry.studentId);
            const obtained = String(entry.obtainedMarks ?? '').trim();
            const studentStatus = entry.status || 'P';
            if (!['P', 'A', 'ML'].includes(studentStatus)) {
                throw Object.assign(new Error('Student status must be Present, Absent, or Medical Leave.'), { validation: true });
            }
            if (!Number.isInteger(studentId) || studentId <= 0) {
                throw Object.assign(new Error('Every entry must contain a valid student.'), { validation: true });
            }
            if (studentStatus !== 'P') continue;
            if (!Number.isInteger(studentId) || obtained === '') {
                throw Object.assign(new Error('Every student must have a marks value.'), { validation: true });
            }
            const marks = Number(obtained);
            if (!Number.isFinite(marks) || marks < 0 || marks > maximumMarks) {
                throw Object.assign(new Error(`Marks must be between 0 and ${maximumMarks}.`), { validation: true });
            }
        }

        transaction = new sql.Transaction(pool);
        await transaction.begin();

        for (const entry of entries) {
            const studentId = Number(entry.studentId);
            const studentStatus = entry.status || 'P';
            const marks = studentStatus === 'P' ? Number(entry.obtainedMarks) : 0;
            const request = new sql.Request(transaction)
                .input('SchoolId', sql.Int, schoolId)
                .input('ScheduleId', sql.Int, Number(scheduleId))
                .input('StudentId', sql.Int, studentId)
                .input('ObtainedMarks', sql.Decimal(6, 2), marks)
                .input('IsAbsent', sql.Bit, studentStatus !== 'P')
                .input('Remarks', sql.NVarChar(300), null)
                .input('EnteredBy', sql.Int, userId);
            if (hasStudentStatus) request.input('StudentStatus', sql.NVarChar(10), studentStatus);

            const studentStatusAssignment = hasStudentStatus
                ? 'StudentStatus = @StudentStatus,'
                : '';
            const studentStatusInsertColumns = hasStudentStatus
                ? ', StudentStatus'
                : '';
            const studentStatusInsertValues = hasStudentStatus
                ? ", @StudentStatus"
                : '';

            await request.query(`
                IF NOT EXISTS (
                    SELECT 1
                    FROM dbo.Students ST
                    INNER JOIN dbo.ExaminationSchedules ES
                        ON ES.ScheduleId = @ScheduleId
                        AND ES.SchoolId = @SchoolId
                        AND ES.ClassId = ST.ClassId
                        AND ES.SectionId = ST.SectionId
                    INNER JOIN dbo.TeacherAssignments TA
                        ON TA.SchoolId = @SchoolId
                        AND TA.TeacherId = @EnteredBy
                        AND TA.ClassId = ES.ClassId
                        AND TA.SectionId = ES.SectionId
                        AND TA.SubjectId = ES.SubjectId
                        AND TA.IsActive = 1
                    WHERE ST.StudentId = @StudentId
                      AND ST.SchoolId = @SchoolId
                      AND ST.IsActive = 1
                )
                    THROW 50011, 'Student is not in this assigned examination.', 1;

                UPDATE dbo.StudentMarks
                SET ObtainedMarks = @ObtainedMarks,
                    IsAbsent = @IsAbsent,
                    ${studentStatusAssignment}
                    Remarks = NULL,
                    EnteredAt = SYSDATETIME()
                WHERE SchoolId = @SchoolId
                  AND ScheduleId = @ScheduleId
                  AND StudentId = @StudentId;

                IF @@ROWCOUNT = 0
                    INSERT INTO dbo.StudentMarks
                    (SchoolId, ScheduleId, StudentId, ObtainedMarks, IsAbsent, Remarks, EnteredBy${studentStatusInsertColumns})
                    VALUES
                    (@SchoolId, @ScheduleId, @StudentId, @ObtainedMarks,
                     @IsAbsent,
                     @Remarks, @EnteredBy${studentStatusInsertValues});
            `);
        }

        await transaction.commit();
        return res.status(200).json({ success: true, message: `Marks saved for ${entries.length} students.` });
    } catch (error) {
        if (transaction) {
            try { await transaction.rollback(); } catch (rollbackError) {
                console.error('Bulk marks rollback error:', rollbackError);
            }
        }
        if (error.validation) {
            return res.status(400).json({ success: false, message: error.message });
        }
        if (error.number === 50011) {
            return res.status(403).json({ success: false, message: 'A student is not in this assigned examination.' });
        }
        console.error('Enter Bulk Student Marks Error:', error);
        return res.status(500).json({ success: false, message: 'Unable to save the complete marks list.' });
    }
};

const getAssignedConfigurations = async (req, res) => {
    try {
        const pool = await poolPromise;
        const result = await pool.request()
            .input('SchoolId', sql.Int, req.user.schoolId)
            .input('TeacherId', sql.Int, req.user.userId)
            .query(`
                SELECT TA.AssignmentId, TA.ExamId, E.ExamName, TA.ClassId, C.ClassName,
                       TA.StreamId, ST.StreamName, TA.SubjectId, SU.SubjectName, SU.MaximumMarks
                FROM dbo.TeacherAssignments TA
                INNER JOIN dbo.Examinations E ON E.ExamId=TA.ExamId AND E.SchoolId=TA.SchoolId
                INNER JOIN dbo.Classes C ON C.ClassId=TA.ClassId AND C.SchoolId=TA.SchoolId
                LEFT JOIN dbo.Streams ST ON ST.StreamId=TA.StreamId AND ST.SchoolId=TA.SchoolId
                INNER JOIN dbo.Subjects SU ON SU.SubjectId=TA.SubjectId AND SU.SchoolId=TA.SchoolId
                  AND SU.ClassId=TA.ClassId AND SU.StreamId=TA.StreamId AND SU.IsActive=1
                WHERE TA.SchoolId=@SchoolId AND TA.TeacherId=@TeacherId
                  AND TA.IsActive=1 AND E.IsActive=1 AND E.ClassId=TA.ClassId
                  AND E.StreamId=TA.StreamId AND E.SubjectId=TA.SubjectId
                ORDER BY E.ExamName, C.DisplayOrder, ST.StreamName, SU.SubjectName
            `);
        return res.status(200).json({ success:true, assignments:result.recordset });
    } catch (error) {
        console.error('Get Assigned Configurations Error:', error);
        return res.status(500).json({ success:false, message:'Unable to load assigned examinations.' });
    }
};

const getStudentsForAssignmentMarks = async (req, res) => {
    try {
        const assignmentId = Number(req.params.assignmentId);
        const pool = await poolPromise;
        const result = await pool.request()
            .input('SchoolId', sql.Int, req.user.schoolId)
            .input('TeacherId', sql.Int, req.user.userId)
            .input('AssignmentId', sql.Int, assignmentId)
            .query(`
                SELECT TA.AssignmentId, TA.ExamId, E.ExamName, TA.ClassId, C.ClassName,
                       TA.StreamId, ST.StreamName, TA.SectionId, TA.SubjectId, SU.SubjectName, SU.MaximumMarks
                FROM dbo.TeacherAssignments TA
                INNER JOIN dbo.Examinations E ON E.ExamId=TA.ExamId AND E.SchoolId=TA.SchoolId
                INNER JOIN dbo.Classes C ON C.ClassId=TA.ClassId AND C.SchoolId=TA.SchoolId
                LEFT JOIN dbo.Streams ST ON ST.StreamId=TA.StreamId AND ST.SchoolId=TA.SchoolId
                INNER JOIN dbo.Subjects SU ON SU.SubjectId=TA.SubjectId AND SU.SchoolId=TA.SchoolId
                  AND SU.ClassId=TA.ClassId AND SU.StreamId=TA.StreamId AND SU.IsActive=1
                WHERE TA.SchoolId=@SchoolId AND TA.TeacherId=@TeacherId
                  AND TA.AssignmentId=@AssignmentId AND TA.IsActive=1
                  AND E.ClassId=TA.ClassId AND E.StreamId=TA.StreamId AND E.SubjectId=TA.SubjectId
            `);
        if (!result.recordset.length) return res.status(403).json({ success:false,message:'Assignment not found or not assigned to you.' });
        const assignment = result.recordset[0];
        const students = await pool.request()
            .input('SchoolId', sql.Int, req.user.schoolId)
            .input('ClassId', sql.Int, assignment.ClassId)
            .input('StreamId', sql.Int, assignment.StreamId)
            .input('SectionId', sql.Int, assignment.SectionId)
            .input('AssignmentId', sql.Int, assignmentId)
            .query(`
                SELECT ST.StudentId, ST.AdmissionNumber, ST.RollNumber, ST.FullName, ST.FatherName,
                       SM.MarkId, SM.ObtainedMarks, SM.IsAbsent, SM.StudentStatus, SM.Remarks
                FROM dbo.Students ST
                LEFT JOIN dbo.StudentMarks SM
                    ON SM.SchoolId=ST.SchoolId AND SM.StudentId=ST.StudentId
                   AND SM.AssignmentId=@AssignmentId
                WHERE ST.SchoolId=@SchoolId AND ST.ClassId=@ClassId
                  AND (@StreamId IS NULL OR ST.StreamId=@StreamId)
                  AND (@SectionId IS NULL OR ST.SectionId=@SectionId)
                  AND ST.IsActive=1
                ORDER BY ST.AdmissionNumber, ST.RollNumber, ST.FullName
            `);
        return res.status(200).json({ success:true, assignment, students:students.recordset });
    } catch (error) {
        console.error('Get Assignment Students Marks Error:', error);
        return res.status(500).json({ success:false,message:'Unable to load students.' });
    }
};

const saveAssignmentMarksBulk = async (req, res) => {
    const assignmentId = Number(req.params.assignmentId);
    const entries = req.body.entries;
    if (!Number.isInteger(assignmentId) || !Array.isArray(entries) || entries.length === 0) {
        return res.status(400).json({ success:false,message:'Assignment and at least one marks entry are required.' });
    }
    let transaction;
    try {
        const pool = await poolPromise;
        transaction = new sql.Transaction(pool);
        await transaction.begin();
        const assignmentResult = await new sql.Request(transaction)
            .input('SchoolId', sql.Int, req.user.schoolId)
            .input('TeacherId', sql.Int, req.user.userId)
            .input('AssignmentId', sql.Int, assignmentId)
            .query(`
                SELECT TA.AssignmentId,TA.ExamId,TA.ClassId,TA.StreamId,TA.SectionId,TA.SubjectId,SU.MaximumMarks
                FROM dbo.TeacherAssignments TA
                INNER JOIN dbo.Subjects SU ON SU.SchoolId=TA.SchoolId AND SU.SubjectId=TA.SubjectId
                  AND SU.ClassId=TA.ClassId AND SU.StreamId=TA.StreamId AND SU.IsActive=1
                WHERE TA.SchoolId=@SchoolId AND TA.TeacherId=@TeacherId
                  AND TA.AssignmentId=@AssignmentId AND TA.IsActive=1
            `);
        if (!assignmentResult.recordset.length) {
            await transaction.rollback();
            return res.status(403).json({ success:false,message:'Assignment not found or not assigned to you.' });
        }
        const assignment = assignmentResult.recordset[0];
        const maximumMarks = Number(assignment.MaximumMarks);
        for (const entry of entries) {
            const studentId = Number(entry.studentId);
            const status = entry.status || 'P';
            if (!Number.isInteger(studentId) || studentId <= 0 || !['P','A','ML'].includes(status)) {
                await transaction.rollback();
                return res.status(400).json({ success:false,message:'Every entry must contain a valid student and attendance status.' });
            }
            if (status === 'P') {
                const obtained = String(entry.obtainedMarks ?? '').trim();
                const marks = Number(obtained);
                if (obtained === '' || !Number.isFinite(marks) || marks < 0 || marks > maximumMarks) {
                    await transaction.rollback();
                    return res.status(400).json({ success:false,message:`Present student marks must be between 0 and ${maximumMarks}.` });
                }
            }
            const validStudent = await new sql.Request(transaction)
                .input('SchoolId', sql.Int, req.user.schoolId)
                .input('StudentId', sql.Int, studentId)
                .input('ClassId', sql.Int, assignment.ClassId)
                .input('StreamId', sql.Int, assignment.StreamId)
                .input('SectionId', sql.Int, assignment.SectionId)
                .query(`
                    SELECT 1 AS Valid FROM dbo.Students
                    WHERE SchoolId=@SchoolId AND StudentId=@StudentId
                      AND ClassId=@ClassId
                      AND (@StreamId IS NULL OR StreamId=@StreamId)
                      AND (@SectionId IS NULL OR SectionId=@SectionId)
                      AND IsActive=1
                `);
            if (!validStudent.recordset.length) {
                await transaction.rollback();
                return res.status(400).json({ success:false,message:'One or more students do not belong to this assigned class and stream.' });
            }
        }
        for (const entry of entries) {
            const status = entry.status || 'P';
            const marks = status === 'P' ? Number(entry.obtainedMarks) : null;
            await new sql.Request(transaction)
                .input('SchoolId',sql.Int,req.user.schoolId)
                .input('AssignmentId',sql.Int,assignmentId)
                .input('ExamId',sql.Int,assignment.ExamId)
                .input('ClassId',sql.Int,assignment.ClassId)
                .input('StreamId',sql.Int,assignment.StreamId)
                .input('SubjectId',sql.Int,assignment.SubjectId)
                .input('StudentId',sql.Int,Number(entry.studentId))
                .input('ObtainedMarks',sql.Decimal(6,2),marks)
                .input('StudentStatus',sql.NVarChar(10),status)
                .input('IsAbsent',sql.Bit,status !== 'P')
                .input('EnteredBy',sql.Int,req.user.userId)
                .query(`
                    UPDATE dbo.StudentMarks SET ScheduleId=NULL,ObtainedMarks=@ObtainedMarks,
                        StudentStatus=@StudentStatus,IsAbsent=@IsAbsent,ExamId=@ExamId,
                        ClassId=@ClassId,StreamId=@StreamId,SubjectId=@SubjectId,EnteredAt=SYSDATETIME()
                    WHERE SchoolId=@SchoolId AND AssignmentId=@AssignmentId AND StudentId=@StudentId;
                    IF @@ROWCOUNT=0
                        INSERT INTO dbo.StudentMarks
                            (SchoolId,ScheduleId,AssignmentId,ExamId,ClassId,StreamId,SubjectId,StudentId,
                             ObtainedMarks,IsAbsent,Remarks,EnteredBy,StudentStatus)
                        VALUES
                            (@SchoolId,NULL,@AssignmentId,@ExamId,@ClassId,@StreamId,@SubjectId,@StudentId,
                             @ObtainedMarks,@IsAbsent,NULL,@EnteredBy,@StudentStatus);
                `);
        }
        await transaction.commit();
        return res.status(200).json({ success:true,message:`Marks saved for ${entries.length} students.` });
    } catch (error) {
        try { await transaction.rollback(); } catch (_) {}
        console.error('Save Assignment Marks Error:', error);
        return res.status(500).json({ success:false,message:'Unable to save marks.' });
    }
};

const deleteAssignmentMarksBulk = async (req, res) => {
    const assignmentId = Number(req.params.assignmentId);
    const studentIds = Array.isArray(req.body.studentIds) ? req.body.studentIds.map(Number).filter(Number.isInteger) : [];
    if (!Number.isInteger(assignmentId) || studentIds.length === 0) {
        return res.status(400).json({ success:false,message:'Select at least one student record to delete.' });
    }
    let transaction;
    try {
        const pool = await poolPromise;
        transaction = new sql.Transaction(pool);
        await transaction.begin();
        const request = new sql.Request(transaction)
            .input('SchoolId',sql.Int,req.user.schoolId).input('TeacherId',sql.Int,req.user.userId)
            .input('AssignmentId',sql.Int,assignmentId);
        const placeholders = studentIds.map((id,index) => {
            request.input(`StudentId${index}`,sql.Int,id);
            return `@StudentId${index}`;
        });
        const result = await request.query(`
            DELETE SM
            FROM dbo.StudentMarks SM
            INNER JOIN dbo.TeacherAssignments TA
                ON TA.SchoolId=SM.SchoolId AND TA.AssignmentId=SM.AssignmentId
               AND TA.TeacherId=@TeacherId AND TA.IsActive=1
            WHERE SM.SchoolId=@SchoolId AND SM.AssignmentId=@AssignmentId
              AND SM.StudentId IN (${placeholders.join(',')});
            SELECT @@ROWCOUNT AS AffectedRows
        `);
        await transaction.commit();
        return res.status(200).json({ success:true,message:`Deleted ${result.recordset[0].AffectedRows} marks record(s).` });
    } catch (error) {
        try { await transaction?.rollback(); } catch (_) {}
        console.error('Delete Assignment Marks Error:', error);
        return res.status(500).json({ success:false,message:'Unable to delete selected marks records.' });
    }
};


module.exports = {
    getTeacherSchedules,
    getStudentsForSchedule,
    enterMarks,
    deleteMarks,
    enterMarksBulk,
    getAssignedConfigurations,
    getStudentsForAssignmentMarks,
    saveAssignmentMarksBulk,
    deleteAssignmentMarksBulk
};