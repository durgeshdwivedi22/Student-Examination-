const { sql, poolPromise } = require('../config/db');

const isPositiveInteger = (value) =>
    Number.isInteger(Number(value)) && Number(value) > 0;

const dateOnly = (value) => {
    if (value instanceof Date) {
        return value.toISOString().slice(0, 10);
    }
    return String(value || '').slice(0, 10);
};

// CREATE EXAM SCHEDULE
const createSchedule = async (req, res) => {

    try {

        const {
            examId,
            classId,
            sectionId,
            subjectId,
            examDate,
           
            maximumMarks,
            passingMarks,
            roomNumber
        } = req.body;

        const schoolId = req.user.schoolId;
        const parsedExamId = Number(examId);
        const parsedClassId = Number(classId);
        const parsedSectionId = Number(sectionId);
        const parsedSubjectId = Number(subjectId);

        if (
            !isPositiveInteger(parsedExamId) ||
            !isPositiveInteger(parsedClassId) ||
            !isPositiveInteger(parsedSectionId) ||
            !isPositiveInteger(parsedSubjectId) ||
            !examDate  ||
            maximumMarks === undefined || passingMarks === undefined
        ) {
            return res.status(400).json({
                success: false,
                message: "All required fields must be provided"
            });
        }

        if (!schoolId) {
            return res.status(403).json({
                success: false,
                message: "School not assigned to this account"
            });
        }

        if (
            !Number.isFinite(Number(maximumMarks)) ||
            !Number.isFinite(Number(passingMarks)) ||
            Number(maximumMarks) <= 0 ||
            Number(passingMarks) < 0 ||
            Number(passingMarks) > Number(maximumMarks)
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid maximum or passing marks"
            });
        }

        const pool = await poolPromise;

        // Validate exam, class, section and subject
        const validation = await pool.request()
            .input('SchoolId', sql.Int, schoolId)
            .input('ExamId', sql.Int, parsedExamId)
            .input('ClassId', sql.Int, parsedClassId)
            .input('SectionId', sql.Int, parsedSectionId)
            .input('SubjectId', sql.Int, parsedSubjectId)
            .query(`
                SELECT E.ExamId, E.StartDate, E.EndDate
                FROM dbo.Examinations E

                INNER JOIN dbo.Classes C
                    ON C.ClassId = @ClassId
                    AND C.SchoolId = E.SchoolId

                INNER JOIN dbo.Sections S
                    ON S.SectionId = @SectionId
                    AND S.ClassId = C.ClassId
                    AND S.SchoolId = E.SchoolId
                LEFT JOIN dbo.Streams Str
                    ON Str.StreamId = S.StreamId
                    AND Str.SchoolId = S.SchoolId

                INNER JOIN dbo.Subjects SU
                    ON SU.SubjectId = @SubjectId
                    AND SU.ClassId = C.ClassId
                    AND SU.SchoolId = E.SchoolId
                    AND (SU.StreamId IS NULL OR SU.StreamId = S.StreamId)
                    AND (SU.SectionId IS NULL OR SU.SectionId = S.SectionId)

                WHERE E.ExamId = @ExamId
                AND E.SchoolId = @SchoolId
                AND E.IsActive = 1
                AND C.IsActive = 1
                AND S.IsActive = 1
                AND (S.StreamId IS NULL OR Str.IsActive = 1)
                AND SU.IsActive = 1
                AND @SchoolId = E.SchoolId
                AND @SchoolId = C.SchoolId
                AND @SchoolId = S.SchoolId
                AND @SchoolId = SU.SchoolId
            `);

        if (validation.recordset.length === 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid examination, class, section or subject selection"
            });
        }
        const exam = validation.recordset[0];
        const examStart = dateOnly(exam.StartDate);
        const examEnd = dateOnly(exam.EndDate);
        const selectedDate = dateOnly(examDate);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(selectedDate) ||
            selectedDate < examStart || selectedDate > examEnd) {
            return res.status(400).json({
                success: false,
                message: 'The timetable date must be between the examination start and end dates.'
            });
        }

        // Insert schedule
        const result = await pool.request()
            .input('SchoolId', sql.Int, schoolId)
            .input('ExamId', sql.Int, parsedExamId)
            .input('ClassId', sql.Int, parsedClassId)
            .input('SectionId', sql.Int, parsedSectionId)
            .input('SubjectId', sql.Int, parsedSubjectId)
            .input('ExamDate', sql.Date, examDate)
         
            .input('MaximumMarks', sql.Decimal(6, 2), maximumMarks)
            .input('PassingMarks', sql.Decimal(6, 2), passingMarks)
            .input('RoomNumber', sql.NVarChar(50), roomNumber || null)

            .query(`
                INSERT INTO dbo.ExaminationSchedules
                (
                    SchoolId,
                    ExamId,
                    ClassId,
                    SectionId,
                    SubjectId,
                    ExamDate,
                  
                    MaximumMarks,
                    PassingMarks,
                    RoomNumber
                )
                OUTPUT INSERTED.*
                VALUES
                (
                  @SchoolId,
@ExamId,
@ClassId,
@SectionId,
@SubjectId,
@ExamDate,

@MaximumMarks,
@PassingMarks,
@RoomNumber
                )
            `);

        return res.status(201).json({
            success: true,
            message: "Examination schedule created successfully",
            schedule: result.recordset[0]
        });

    } catch (error) {

        console.error("Create Schedule Error:", error);

        if (error.number === 2601 || error.number === 2627) {
            return res.status(409).json({
                success: false,
                message: "This subject is already scheduled for this class and section"
            });
        }

        return res.status(500).json({
            success: false,
            message: "Internal Server Error"
        });

    }
};


// GET ALL EXAM SCHEDULES
const getSchedules = async (req, res) => {

    try {

        const schoolId = req.user.schoolId;

        const pool = await poolPromise;

        const result = await pool.request()
            .input('SchoolId', sql.Int, schoolId)
            .query(`
                SELECT
                    ES.ScheduleId,
                    ES.ExamId,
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
                   
                    ES.MaximumMarks,
                    ES.PassingMarks,
                    ES.RoomNumber,
                    ES.IsActive,
                    E.IsActive AS ExamIsActive

                FROM dbo.ExaminationSchedules ES

                INNER JOIN dbo.Examinations E
                    ON ES.ExamId = E.ExamId
                    AND ES.SchoolId = E.SchoolId
                INNER JOIN dbo.Classes C
                    ON ES.ClassId = C.ClassId

                INNER JOIN dbo.Sections S
                    ON ES.SectionId = S.SectionId
                    AND ES.ClassId = S.ClassId
                    AND ES.SchoolId = S.SchoolId
                LEFT JOIN dbo.Streams Str
                    ON Str.StreamId = S.StreamId AND Str.SchoolId = S.SchoolId

                INNER JOIN dbo.Subjects SU
                    ON ES.SubjectId = SU.SubjectId

                WHERE ES.SchoolId = @SchoolId

                ORDER BY ES.ExamDate, ES.ScheduleId
            `);

        return res.status(200).json({
            success: true,
            schedules: result.recordset
        });

    } catch (error) {

        console.error("Get Schedules Error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal Server Error"
        });

    }
};


// GET SCHEDULES BY EXAMINATION
const getSchedulesByExam = async (req, res) => {

    try {

        const { examId } = req.params;
        const schoolId = req.user.schoolId;

        const pool = await poolPromise;

        const result = await pool.request()
            .input('ExamId', sql.Int, examId)
            .input('SchoolId', sql.Int, schoolId)
            .query(`
                SELECT
                    ES.*,
                    C.ClassName,
                    S.SectionName,
                    ST.StreamName,
                    SU.SubjectName

                FROM dbo.ExaminationSchedules ES

                INNER JOIN dbo.Examinations E
                    ON E.ExamId = ES.ExamId AND E.SchoolId = ES.SchoolId

                INNER JOIN dbo.Classes C
                    ON ES.ClassId = C.ClassId
                INNER JOIN dbo.Sections S
                    ON ES.SectionId = S.SectionId
                    AND ES.ClassId = S.ClassId
                    AND ES.SchoolId = S.SchoolId
                LEFT JOIN dbo.Streams ST
                    ON ST.StreamId = S.StreamId AND ST.SchoolId = S.SchoolId

                INNER JOIN dbo.Subjects SU
                    ON ES.SubjectId = SU.SubjectId

                WHERE ES.ExamId = @ExamId
                AND ES.SchoolId = @SchoolId

                ORDER BY ES.ExamDate, ES.ScheduleId
            `);

        return res.status(200).json({
            success: true,
            schedules: result.recordset
        });

    } catch (error) {

        console.error("Get Schedules By Exam Error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal Server Error"
        });

    }
};


const updateSchedule = async (req, res) => {
    try {
        const scheduleId = Number(req.params.scheduleId);
        const schoolId = req.user.schoolId;
        const { examId, classId, sectionId, subjectId, examDate, maximumMarks, passingMarks, roomNumber } = req.body;
        const parsedExamId = Number(examId);
        const parsedClassId = Number(classId);
        const parsedSectionId = Number(sectionId);
        const parsedSubjectId = Number(subjectId);
        if (!isPositiveInteger(scheduleId) ||
            !isPositiveInteger(parsedExamId) ||
            !isPositiveInteger(parsedClassId) ||
            !isPositiveInteger(parsedSectionId) ||
            !isPositiveInteger(parsedSubjectId) ||
            !examDate ||
            maximumMarks === undefined || passingMarks === undefined) {
            return res.status(400).json({ success:false, message:'All required timetable fields must be provided.' });
        }
        if (Number(passingMarks) < 0 || Number(passingMarks) > Number(maximumMarks) || Number(maximumMarks) <= 0) {
            return res.status(400).json({ success:false, message:'Invalid maximum or passing marks.' });
        }
        const pool = await poolPromise;
        const validation = await pool.request()
            .input('SchoolId', sql.Int, schoolId)
            .input('ExamId', sql.Int, parsedExamId)
            .input('ClassId', sql.Int, parsedClassId)
            .input('SectionId', sql.Int, parsedSectionId)
            .input('SubjectId', sql.Int, parsedSubjectId)
            .query(`
                SELECT E.ExamId, E.StartDate, E.EndDate
                FROM dbo.Examinations E
                INNER JOIN dbo.Classes C
                    ON C.ClassId = @ClassId AND C.SchoolId = E.SchoolId
                INNER JOIN dbo.Sections S
                    ON S.SectionId = @SectionId AND S.ClassId = C.ClassId AND S.SchoolId = E.SchoolId
                LEFT JOIN dbo.Streams ST
                    ON ST.StreamId = S.StreamId AND ST.SchoolId = S.SchoolId
                INNER JOIN dbo.Subjects SU
                    ON SU.SubjectId = @SubjectId AND SU.ClassId = C.ClassId AND SU.SchoolId = E.SchoolId
                   AND (SU.StreamId IS NULL OR SU.StreamId = S.StreamId)
                   AND (SU.SectionId IS NULL OR SU.SectionId = S.SectionId)
                WHERE E.ExamId = @ExamId AND E.SchoolId = @SchoolId AND E.IsActive = 1
                  AND C.IsActive = 1
                  AND S.IsActive = 1 AND (S.StreamId IS NULL OR ST.IsActive = 1)
                  AND SU.IsActive = 1;
            `);
        if (!validation.recordset.length) {
            return res.status(400).json({
                success: false,
                message: 'The exam, class, section, and subject must belong to a valid structure.'
            });
        }
        const exam = validation.recordset[0];
        const examStart = dateOnly(exam.StartDate);
        const examEnd = dateOnly(exam.EndDate);
        const selectedDate = dateOnly(examDate);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(selectedDate) ||
            selectedDate < examStart || selectedDate > examEnd) {
            return res.status(400).json({
                success: false,
                message: 'The timetable date must be between the examination start and end dates.'
            });
        }
        const result = await pool.request()
            .input('ScheduleId', sql.Int, scheduleId).input('SchoolId', sql.Int, schoolId)
            .input('ExamId', sql.Int, parsedExamId).input('ClassId', sql.Int, parsedClassId)
            .input('SectionId', sql.Int, parsedSectionId).input('SubjectId', sql.Int, parsedSubjectId)
            .input('ExamDate', sql.Date, examDate).input('MaximumMarks', sql.Decimal(6,2), Number(maximumMarks))
            .input('PassingMarks', sql.Decimal(6,2), Number(passingMarks)).input('RoomNumber', sql.NVarChar(50), roomNumber || null)
            .query(`
                UPDATE dbo.ExaminationSchedules
                SET ExamId=@ExamId, ClassId=@ClassId, SectionId=@SectionId, SubjectId=@SubjectId,
                    ExamDate=@ExamDate,
                    MaximumMarks=@MaximumMarks, PassingMarks=@PassingMarks, RoomNumber=@RoomNumber
                WHERE ScheduleId=@ScheduleId AND SchoolId=@SchoolId;
                SELECT @@ROWCOUNT AS AffectedRows;
            `);
        if (result.recordset[0].AffectedRows === 0) return res.status(404).json({ success:false, message:'Timetable record not found.' });
        return res.status(200).json({ success:true, message:'Timetable entry updated successfully.' });
    } catch (error) {
        console.error('Update Schedule Error:', error);
        if (error.number === 2601 || error.number === 2627) return res.status(409).json({ success:false, message:'This subject is already scheduled for this class and section.' });
        return res.status(500).json({ success:false, message:'Unable to update timetable entry.' });
    }
};

const deleteSchedule = async (req, res) => {
    try {
        const scheduleId = Number(req.params.scheduleId);
        const schoolId = req.user.schoolId;
        const pool = await poolPromise;
        const result = await pool.request()
            .input('ScheduleId', sql.Int, scheduleId).input('SchoolId', sql.Int, schoolId)
            .query(`DELETE FROM dbo.ExaminationSchedules WHERE ScheduleId=@ScheduleId AND SchoolId=@SchoolId;
                    SELECT @@ROWCOUNT AS AffectedRows;`);
        if (result.recordset[0].AffectedRows === 0) return res.status(404).json({ success:false, message:'Timetable record not found.' });
        return res.status(200).json({ success:true, message:'Timetable entry deleted successfully.' });
    } catch (error) {
        console.error('Delete Schedule Error:', error);
        if (error.number === 547) return res.status(409).json({ success:false, message:'Timetable entry cannot be deleted because marks or results exist.' });
        return res.status(500).json({ success:false, message:'Unable to delete timetable entry.' });
    }
};

module.exports = {
    createSchedule,
    getSchedules,
    getSchedulesByExam,
    updateSchedule,
    deleteSchedule
};