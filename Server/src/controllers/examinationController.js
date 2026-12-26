const { sql, poolPromise } = require('../config/db');

const positive = (value) => Number.isInteger(Number(value)) && Number(value) > 0;

const createExamination = async (req, res) => {
    try {
        const schoolId = req.user.schoolId;
        const examName = typeof req.body.examName === 'string' ? req.body.examName.trim() : '';
        const classId = Number(req.body.classId);
        const streamId = Number(req.body.streamId);
        const subjectId = Number(req.body.subjectId);

        if (!schoolId) return res.status(403).json({ success: false, message: 'School not assigned to this account.' });
        if (!examName || examName.length > 200) return res.status(400).json({ success: false, message: 'A valid examination name is required.' });
        if (![classId, streamId, subjectId].every(positive)) {
            return res.status(400).json({ success: false, message: 'Class, stream, and subject are required.' });
        }

        const pool = await poolPromise;
        const transaction = new sql.Transaction(pool);
        await transaction.begin();
        try {
            const valid = await new sql.Request(transaction)
                .input('SchoolId', sql.Int, schoolId)
                .input('ClassId', sql.Int, classId)
                .input('StreamId', sql.Int, streamId)
                .input('SubjectId', sql.Int, subjectId)
                .query(`
                    SELECT C.ClassId, ST.StreamId, SU.SubjectId
                    FROM dbo.Classes C
                    INNER JOIN dbo.ClassStreams CS
                        ON CS.SchoolId = C.SchoolId AND CS.ClassId = C.ClassId
                    INNER JOIN dbo.Streams ST
                        ON ST.SchoolId = CS.SchoolId AND ST.StreamId = CS.StreamId
                    INNER JOIN dbo.Subjects SU
                        ON SU.SchoolId = C.SchoolId AND SU.ClassId = C.ClassId
                       AND SU.StreamId = ST.StreamId AND SU.SubjectId = @SubjectId
                    WHERE C.SchoolId = @SchoolId AND C.IsActive = 1
                      AND C.ClassId = @ClassId AND ST.StreamId = @StreamId
                      AND ST.IsActive = 1 AND SU.IsActive = 1;
                `);
            if (!valid.recordset.length) {
                await transaction.rollback();
                return res.status(400).json({ success: false, message: 'The class, stream, and subject combination is invalid.' });
            }

            const examType = await new sql.Request(transaction)
                .input('SchoolId', sql.Int, schoolId)
                .query(`SELECT TOP 1 ExamTypeId, ExamTypeName FROM dbo.ExamTypes WHERE SchoolId=@SchoolId AND IsActive=1 ORDER BY ExamTypeId`);
            if (!examType.recordset.length) {
                await transaction.rollback();
                return res.status(409).json({ success: false, message: 'No examination category is configured.' });
            }

            const duplicate = await new sql.Request(transaction)
                .input('SchoolId', sql.Int, schoolId)
                .input('ExamName', sql.NVarChar(200), examName)
                .input('ClassId', sql.Int, classId)
                .input('StreamId', sql.Int, streamId)
                .input('SubjectId', sql.Int, subjectId)
                .query(`
                    SELECT TOP 1 ExamId FROM dbo.Examinations
                    WHERE SchoolId=@SchoolId AND ExamName=@ExamName
                      AND ClassId=@ClassId AND StreamId=@StreamId AND SubjectId=@SubjectId
                `);
            if (duplicate.recordset.length) {
                await transaction.rollback();
                return res.status(409).json({ success: false, message: 'This examination configuration already exists.' });
            }

            const type = examType.recordset[0];
            const inserted = await new sql.Request(transaction)
                .input('SchoolId', sql.Int, schoolId)
                .input('ExamName', sql.NVarChar(200), examName)
                .input('ExamTypeId', sql.Int, type.ExamTypeId)
                .input('ExamType', sql.NVarChar(100), type.ExamTypeName)
                .input('ClassId', sql.Int, classId)
                .input('StreamId', sql.Int, streamId)
                .input('SubjectId', sql.Int, subjectId)
                .query(`
                    INSERT INTO dbo.Examinations
                        (SchoolId, ExamTypeId, ExamName, ExamType, StartDate, EndDate, Description, ClassId, StreamId, SubjectId)
                    OUTPUT INSERTED.*
                    VALUES
                        (@SchoolId, @ExamTypeId, @ExamName, @ExamType, CONVERT(date, SYSDATETIME()), CONVERT(date, SYSDATETIME()), NULL, @ClassId, @StreamId, @SubjectId);
                `);
            await transaction.commit();
            return res.status(201).json({ success: true, message: 'Examination created successfully.', examination: inserted.recordset[0] });
        } catch (error) {
            await transaction.rollback();
            throw error;
        }
    } catch (error) {
        console.error('Create Examination Error:', error);
        if (error.number === 2601 || error.number === 2627) return res.status(409).json({ success: false, message: 'This examination configuration already exists.' });
        return res.status(500).json({ success: false, message: 'Unable to create examination.' });
    }
};

const getExaminations = async (req, res) => {
    try {
        const pool = await poolPromise;
        const result = await pool.request()
            .input('SchoolId', sql.Int, req.user.schoolId)
            .query(`
                SELECT E.ExamId, E.ExamName, E.ClassId, E.StreamId, E.SubjectId,
                       C.ClassName, ST.StreamName, SU.SubjectName, E.IsActive,
                       SU.MaximumMarks
                FROM dbo.Examinations E
                LEFT JOIN dbo.Classes C ON C.SchoolId=E.SchoolId AND C.ClassId=E.ClassId
                LEFT JOIN dbo.Streams ST ON ST.SchoolId=E.SchoolId AND ST.StreamId=E.StreamId
                LEFT JOIN dbo.Subjects SU ON SU.SchoolId=E.SchoolId AND SU.SubjectId=E.SubjectId
                WHERE E.SchoolId=@SchoolId
                ORDER BY E.ExamId DESC;
            `);
        return res.status(200).json({ success: true, examinations: result.recordset });
    } catch (error) {
        console.error('Get Examinations Error:', error);
        return res.status(500).json({ success: false, message: 'Unable to load examinations.' });
    }
};

const getExaminationById = async (req, res) => {
    try {
        const examId = Number(req.params.examId);
        const pool = await poolPromise;
        const result = await pool.request()
            .input('ExamId', sql.Int, examId)
            .input('SchoolId', sql.Int, req.user.schoolId)
            .query(`
                SELECT E.*, C.ClassName, ST.StreamName, SU.SubjectName, SU.MaximumMarks
                FROM dbo.Examinations E
                LEFT JOIN dbo.Classes C ON C.SchoolId=E.SchoolId AND C.ClassId=E.ClassId
                LEFT JOIN dbo.Streams ST ON ST.SchoolId=E.SchoolId AND ST.StreamId=E.StreamId
                LEFT JOIN dbo.Subjects SU ON SU.SchoolId=E.SchoolId AND SU.SubjectId=E.SubjectId
                WHERE E.ExamId=@ExamId AND E.SchoolId=@SchoolId
            `);
        if (!result.recordset.length) return res.status(404).json({ success: false, message: 'Examination not found.' });
        return res.status(200).json({ success: true, examination: result.recordset[0] });
    } catch (error) {
        console.error('Get Examination Details Error:', error);
        return res.status(500).json({ success: false, message: 'Unable to load examination.' });
    }
};

const updateExamination = async (req, res) => {
    try {
        const examId = Number(req.params.examId);
        const examName = typeof req.body.examName === 'string' ? req.body.examName.trim() : '';
        const classId = Number(req.body.classId);
        const streamId = Number(req.body.streamId);
        const subjectId = Number(req.body.subjectId);
        if (!positive(examId) || !examName || ![classId, streamId, subjectId].every(positive)) {
            return res.status(400).json({ success: false, message: 'Examination name, class, stream, and subject are required.' });
        }
        const pool = await poolPromise;
        const valid = await pool.request()
            .input('SchoolId', sql.Int, req.user.schoolId).input('ClassId', sql.Int, classId)
            .input('StreamId', sql.Int, streamId).input('SubjectId', sql.Int, subjectId)
            .query(`
                SELECT 1 FROM dbo.Classes C
                INNER JOIN dbo.ClassStreams CS ON CS.SchoolId=C.SchoolId AND CS.ClassId=C.ClassId
                INNER JOIN dbo.Streams ST ON ST.SchoolId=CS.SchoolId AND ST.StreamId=CS.StreamId
                INNER JOIN dbo.Subjects SU ON SU.SchoolId=C.SchoolId AND SU.ClassId=C.ClassId
                    AND SU.StreamId=ST.StreamId AND SU.SubjectId=@SubjectId
                WHERE C.SchoolId=@SchoolId AND C.ClassId=@ClassId AND C.IsActive=1
                  AND ST.StreamId=@StreamId AND ST.IsActive=1 AND SU.IsActive=1
            `);
        if (!valid.recordset.length) return res.status(400).json({ success: false, message: 'The class, stream, and subject combination is invalid.' });
        const result = await pool.request()
            .input('ExamId', sql.Int, examId).input('SchoolId', sql.Int, req.user.schoolId)
            .input('ExamName', sql.NVarChar(200), examName).input('ClassId', sql.Int, classId)
            .input('StreamId', sql.Int, streamId).input('SubjectId', sql.Int, subjectId)
            .query(`
                UPDATE dbo.Examinations SET ExamName=@ExamName, ClassId=@ClassId, StreamId=@StreamId, SubjectId=@SubjectId
                WHERE ExamId=@ExamId AND SchoolId=@SchoolId;
                SELECT @@ROWCOUNT AS AffectedRows;
            `);
        if (!result.recordset[0].AffectedRows) return res.status(404).json({ success: false, message: 'Examination not found.' });
        return res.status(200).json({ success: true, message: 'Examination updated successfully.' });
    } catch (error) {
        console.error('Update Examination Error:', error);
        if (error.number === 2601 || error.number === 2627) return res.status(409).json({ success: false, message: 'This examination configuration already exists.' });
        return res.status(500).json({ success: false, message: 'Unable to update examination.' });
    }
};

const setExaminationActive = async (req, res, active) => {
    try {
        const examId = Number(req.params.examId);
        const pool = await poolPromise;
        const result = await pool.request()
            .input('ExamId', sql.Int, examId)
            .input('SchoolId', sql.Int, req.user.schoolId)
            .input('IsActive', sql.Bit, active)
            .query(`UPDATE dbo.Examinations SET IsActive=@IsActive WHERE ExamId=@ExamId AND SchoolId=@SchoolId;
                    SELECT @@ROWCOUNT AS AffectedRows;`);
        if (!result.recordset[0].AffectedRows) return res.status(404).json({ success: false, message: 'Examination not found.' });
        return res.status(200).json({ success: true, message: active ? 'Examination restored successfully.' : 'Examination removed successfully.' });
    } catch (error) {
        console.error('Set Examination Active Error:', error);
        return res.status(500).json({ success: false, message: 'Unable to update examination.' });
    }
};

const deactivateExamination = (req, res) => setExaminationActive(req, res, false);
const activateExamination = (req, res) => setExaminationActive(req, res, true);

const deleteExamination = async (req, res) => {
    try {
        const pool = await poolPromise;
        const result = await pool.request()
            .input('ExamId', sql.Int, Number(req.params.examId)).input('SchoolId', sql.Int, req.user.schoolId)
            .query(`DELETE FROM dbo.Examinations WHERE ExamId=@ExamId AND SchoolId=@SchoolId;
                    SELECT @@ROWCOUNT AS AffectedRows;`);
        if (!result.recordset[0].AffectedRows) return res.status(404).json({ success: false, message: 'Examination not found.' });
        return res.status(200).json({ success: true, message: 'Examination deleted permanently.' });
    } catch (error) {
        if (error.number === 547) return res.status(409).json({ success: false, message: 'Examination cannot be deleted because it is still in use.' });
        console.error('Delete Examination Error:', error);
        return res.status(500).json({ success: false, message: 'Unable to delete examination.' });
    }
};

module.exports = { createExamination, getExaminations, getExaminationById, deactivateExamination, updateExamination, activateExamination, deleteExamination };
