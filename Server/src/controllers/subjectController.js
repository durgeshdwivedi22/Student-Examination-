const { sql, poolPromise } = require('../config/db');

// CREATE SUBJECT
const createSubject = async (req, res) => {

    try {

        const {
            classId,
            subjectName,
            subjectCode,
            maximumMarks,
            streamId
        } = req.body;

        const schoolId = req.user.schoolId;

        if (!classId || !subjectName) {
            return res.status(400).json({
                success: false,
                message: "Class ID and subject name are required"
            });
        }

        if (!schoolId) {
            return res.status(403).json({
                success: false,
                message: "School not assigned to this account"
            });
        }

        const pool = await poolPromise;

        // Verify class belongs to this school
        const classResult = await pool.request()
            .input('ClassId', sql.Int, classId)
            .input('SchoolId', sql.Int, schoolId)
            .query(`
                SELECT ClassId
                FROM dbo.Classes
                WHERE ClassId = @ClassId
                AND SchoolId = @SchoolId
            `);

        if (classResult.recordset.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Class not found in your school"
            });
        }

        const subjectCodeValue = subjectCode ? subjectCode.trim() : null;
        const parsedMaximumMarks = Number(maximumMarks ?? 100);
        if (!Number.isInteger(parsedMaximumMarks) || parsedMaximumMarks <= 0 || parsedMaximumMarks > 10000) {
            return res.status(400).json({ success: false, message: 'Maximum marks must be between 1 and 10000.' });
        }
        const parsedStreamId = streamId === '' || streamId === null || streamId === undefined
            ? null
            : Number(streamId);
        if (parsedStreamId !== null && (!Number.isInteger(parsedStreamId) || parsedStreamId <= 0)) {
            return res.status(400).json({ success: false, message: 'Select a valid stream.' });
        }

        if (parsedStreamId !== null) {
            const streamMapping = await pool.request()
                .input('SchoolId', sql.Int, schoolId)
                .input('ClassId', sql.Int, classId)
                .input('StreamId', sql.Int, parsedStreamId)
                .query(`
                    SELECT 1 AS Valid
                    FROM dbo.ClassStreams
                    WHERE SchoolId=@SchoolId AND ClassId=@ClassId AND StreamId=@StreamId
                `);
            if (!streamMapping.recordset.length) {
                return res.status(400).json({ success: false, message: 'The subject stream is not associated with this class.' });
            }
        }

        // Check duplicate subject
        const existingSubject = await pool.request()
            .input('ClassId', sql.Int, classId)
            .input('SchoolId', sql.Int, schoolId)
            .input('SubjectName', sql.NVarChar(150), subjectName.trim())
            .input('StreamId', sql.Int, parsedStreamId)
            .query(`
                SELECT SubjectId
                FROM dbo.Subjects
                WHERE ClassId = @ClassId
                AND SchoolId = @SchoolId
                AND SubjectName = @SubjectName
                AND (
                    (@StreamId IS NULL AND StreamId IS NULL)
                    OR StreamId = @StreamId
                )
            `);

        if (existingSubject.recordset.length > 0) {
            return res.status(409).json({
                success: false,
                message: "Subject already exists in this class"
            });
        }

        const masterResult = await pool.request()
            .input('SchoolId', sql.Int, schoolId)
            .input('SubjectName', sql.NVarChar(150), subjectName.trim())
            .input('SubjectCode', sql.NVarChar(50), subjectCodeValue)
            .input('MaximumMarks', sql.Int, parsedMaximumMarks)
            .query(`
                IF NOT EXISTS (
                    SELECT 1 FROM dbo.SubjectMasters
                    WHERE SchoolId = @SchoolId AND SubjectName = @SubjectName
                )
                    INSERT INTO dbo.SubjectMasters (SchoolId, SubjectName, SubjectCode, MaximumMarks)
                    VALUES (@SchoolId, @SubjectName, @SubjectCode, @MaximumMarks);
                SELECT SubjectMasterId
                FROM dbo.SubjectMasters
                WHERE SchoolId = @SchoolId AND SubjectName = @SubjectName;
            `);
        const subjectMasterId = masterResult.recordset[0]?.SubjectMasterId;
        if (!subjectMasterId) {
            return res.status(500).json({ success: false, message: 'Unable to prepare subject master.' });
        }

        // Insert class mapping for the reusable subject master.
        const result = await pool.request()
            .input('SchoolId', sql.Int, schoolId)
            .input('ClassId', sql.Int, classId)
            .input('StreamId', sql.Int, parsedStreamId)
            .input('SubjectMasterId', sql.Int, subjectMasterId)
            .input('SubjectName', sql.NVarChar(150), subjectName.trim())
            .input('SubjectCode', sql.NVarChar(50), subjectCodeValue)
            .input('MaximumMarks', sql.Int, parsedMaximumMarks)
            .query(`
                INSERT INTO dbo.Subjects
                (
                    SchoolId,
                    ClassId,
                    SubjectMasterId,
                    SubjectName,
                    SubjectCode,
                    StreamId,
                    MaximumMarks
                )
                OUTPUT INSERTED.*
                VALUES
                (
                    @SchoolId,
                    @ClassId,
                    @SubjectMasterId,
                    @SubjectName,
                    @SubjectCode,
                    @StreamId,
                    @MaximumMarks
                )
            `);

        return res.status(201).json({
            success: true,
            message: "Subject created successfully",
            subject: result.recordset[0]
        });

    } catch (error) {

        console.error("Create Subject Error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal Server Error"
        });

    }

};


// GET SUBJECTS
const getSubjects = async (req, res) => {

    try {

        const schoolId = req.user.schoolId;

        if (!schoolId) {
            return res.status(403).json({
                success: false,
                message: "School not assigned to this account"
            });
        }

        const pool = await poolPromise;

        const result = await pool.request()
            .input('SchoolId', sql.Int, schoolId)
            .query(`
                SELECT
                    S.SubjectId,
                    S.SubjectMasterId,
                    S.SubjectName,
                    S.SubjectCode,
                    S.MaximumMarks,
                    S.ClassId,
                    S.StreamId,
                    ST.StreamName,
                    S.SectionId,
                    SEC.SectionName,
                    C.ClassName,
                    S.IsActive
                FROM dbo.Subjects S
                INNER JOIN dbo.Classes C
                    ON S.ClassId = C.ClassId
                    AND S.SchoolId = C.SchoolId
                LEFT JOIN dbo.Streams ST
                    ON ST.StreamId = S.StreamId
                    AND ST.SchoolId = S.SchoolId
                LEFT JOIN dbo.Sections SEC
                    ON SEC.SectionId = S.SectionId
                    AND SEC.SchoolId = S.SchoolId
                WHERE S.SchoolId = @SchoolId
                ORDER BY C.DisplayOrder, ST.StreamName, S.SubjectName
            `);

        return res.status(200).json({
            success: true,
            subjects: result.recordset
        });

    } catch (error) {

        console.error("Get Subjects Error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal Server Error"
        });

    }

};

const updateSubject = async (req, res) => {
    try {
        const subjectId = Number(req.params.subjectId);
        const schoolId = req.user.schoolId;
        const subjectName = typeof req.body.subjectName === 'string' ? req.body.subjectName.trim() : '';
        const subjectCode = typeof req.body.subjectCode === 'string' ? req.body.subjectCode.trim() : '';
        const maximumMarks = req.body.maximumMarks === undefined || req.body.maximumMarks === ''
            ? 100
            : Number(req.body.maximumMarks);

        if (!Number.isInteger(subjectId) || subjectId <= 0) {
            return res.status(400).json({ success: false, message: 'Invalid subject ID.' });
        }
        if (!schoolId) {
            return res.status(403).json({ success: false, message: 'School not assigned to this account.' });
        }
        if (!subjectName) {
            return res.status(400).json({ success: false, message: 'Subject name is required.' });
        }
        if (!Number.isInteger(maximumMarks) || maximumMarks <= 0 || maximumMarks > 10000) {
            return res.status(400).json({ success: false, message: 'Maximum marks must be between 1 and 10000.' });
        }

        const result = await (await poolPromise).request()
            .input('SubjectId', sql.Int, subjectId)
            .input('SchoolId', sql.Int, schoolId)
            .input('SubjectName', sql.NVarChar(150), subjectName)
            .input('SubjectCode', sql.NVarChar(50), subjectCode || null)
            .input('MaximumMarks', sql.Int, maximumMarks)
            .query(`
                UPDATE dbo.Subjects
                SET SubjectName = @SubjectName,
                    SubjectCode = @SubjectCode,
                    MaximumMarks = @MaximumMarks
                OUTPUT INSERTED.SubjectId, INSERTED.SubjectName, INSERTED.SubjectCode,
                       INSERTED.MaximumMarks, INSERTED.ClassId, INSERTED.IsActive
                WHERE SubjectId = @SubjectId AND SchoolId = @SchoolId;
            `);

        if (!result.recordset.length) {
            return res.status(404).json({ success: false, message: 'Subject not found in your school.' });
        }
        return res.status(200).json({ success: true, message: 'Subject updated successfully.', subject: result.recordset[0] });
    } catch (error) {
        console.error('Update Subject Error:', error);
        if (error.number === 2601 || error.number === 2627) {
            return res.status(409).json({ success: false, message: 'This subject already exists in the class.' });
        }
        return res.status(500).json({ success: false, message: 'Unable to update subject.' });
    }
};

const deactivateSubject = async (req, res) => {
    try {
        const subjectId = parseInt(req.params.subjectId);
        const schoolId = req.user.schoolId;
        if (!subjectId) return res.status(400).json({ success: false, message: 'Invalid subject ID.' });
        const pool = await poolPromise;
        const result = await pool.request()
            .input('SubjectId', sql.Int, subjectId)
            .input('SchoolId', sql.Int, schoolId)
            .query(`
                UPDATE dbo.Subjects SET IsActive = 0
                WHERE SubjectId = @SubjectId AND SchoolId = @SchoolId;
                SELECT @@ROWCOUNT AS AffectedRows;
            `);
        if (result.recordset[0].AffectedRows === 0) {
            return res.status(404).json({ success: false, message: 'Subject not found in this school.' });
        }
        return res.status(200).json({ success: true, message: 'Subject removed successfully.' });
    } catch (error) {
        console.error('Deactivate Subject Error:', error);
        return res.status(500).json({ success: false, message: 'Unable to remove subject.' });
    }
};

const activateSubject = async (req, res) => {
    try {
        const subjectId = Number(req.params.subjectId);
        const schoolId = req.user.schoolId;
        if (!Number.isInteger(subjectId) || subjectId <= 0) return res.status(400).json({ success: false, message: 'Invalid subject ID.' });
        const result = await (await poolPromise).request()
            .input('SubjectId', sql.Int, subjectId)
            .input('SchoolId', sql.Int, schoolId)
            .query(`
                UPDATE SU
                SET IsActive = 1
                FROM dbo.Subjects SU
                INNER JOIN dbo.Classes C ON C.ClassId = SU.ClassId AND C.SchoolId = SU.SchoolId
                WHERE SU.SubjectId = @SubjectId AND SU.SchoolId = @SchoolId
                  AND SU.IsActive = 0 AND C.IsActive = 1;
                SELECT @@ROWCOUNT AS AffectedRows;
            `);
        if (!result.recordset[0].AffectedRows) {
            return res.status(404).json({ success: false, message: 'Inactive subject not found or its class is inactive.' });
        }
        return res.status(200).json({ success: true, message: 'Subject reactivated successfully.' });
    } catch (error) {
        console.error('Activate Subject Error:', error);
        return res.status(500).json({ success: false, message: 'Unable to reactivate subject.' });
    }
};

module.exports = {
    createSubject,
    getSubjects,
    updateSubject,
    deactivateSubject,
    activateSubject
};