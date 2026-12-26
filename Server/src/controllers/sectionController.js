
const { sql, poolPromise } = require('../config/db');

// CREATE SECTION
const createSection = async (req, res) => {

    try {

        const { classId, streamId, sectionName } = req.body;

        const schoolId = req.user.schoolId;

        const parsedClassId = Number(classId);
        const parsedStreamId = streamId === '' || streamId === undefined || streamId === null ? null : Number(streamId);
        if (!Number.isInteger(parsedClassId) || parsedClassId <= 0 ||
            (parsedStreamId !== null && (!Number.isInteger(parsedStreamId) || parsedStreamId <= 0)) ||
            typeof sectionName !== 'string' || !sectionName.trim()) {
            return res.status(400).json({
                success: false,
                message: "Select a valid class and enter a section name."
            });
        }

        if (!schoolId) {
            return res.status(403).json({
                success: false,
                message: "School not assigned to this account"
            });
        }

        const pool = await poolPromise;

        // Verify that class belongs to this school
        const classResult = await pool.request()
            .input('ClassId', sql.Int, parsedClassId)
            .input('StreamId', sql.Int, parsedStreamId)
            .input('SchoolId', sql.Int, schoolId)
            .query(`
                SELECT C.ClassId,
                    COUNT(CS.StreamId) AS MappedStreamCount,
                    SUM(CASE WHEN CS.StreamId = @StreamId AND ST.IsActive = 1 THEN 1 ELSE 0 END) AS SelectedStreamIsActive
                FROM dbo.Classes C
                LEFT JOIN dbo.ClassStreams CS ON CS.ClassId = C.ClassId AND CS.SchoolId = C.SchoolId
                LEFT JOIN dbo.Streams ST ON ST.StreamId = CS.StreamId AND ST.SchoolId = CS.SchoolId
                WHERE C.ClassId = @ClassId AND C.SchoolId = @SchoolId AND C.IsActive = 1
                GROUP BY C.ClassId
            `);

        const classRecord = classResult.recordset[0];
        if (!classRecord) {
            return res.status(404).json({
                success: false,
                message: "Active class not found in your school"
            });
        }
        if ((classRecord.MappedStreamCount === 0 && parsedStreamId !== null) ||
            (parsedStreamId !== null && !classRecord.SelectedStreamIsActive)) {
            return res.status(400).json({
                success: false,
                message: classRecord.MappedStreamCount > 0
                    ? "Select an active stream mapped to this class or leave it blank for a general section."
                    : "This class does not use a stream."
            });
        }

        // Check duplicate section
        const existingSection = await pool.request()
            .input('ClassId', sql.Int, parsedClassId)
            .input('StreamId', sql.Int, parsedStreamId)
            .input('SchoolId', sql.Int, schoolId)
            .input('SectionName', sql.NVarChar(50), sectionName.trim())
            .query(`
                SELECT SectionId
                FROM dbo.Sections
                WHERE ClassId = @ClassId
                AND SchoolId = @SchoolId
                AND ((StreamId = @StreamId) OR (StreamId IS NULL AND @StreamId IS NULL))
                AND SectionName = @SectionName
            `);

        if (existingSection.recordset.length > 0) {
            return res.status(409).json({
                success: false,
                message: "Section already exists"
            });
        }

        const masterResult = await pool.request()
            .input('SchoolId', sql.Int, schoolId)
            .input('SectionName', sql.NVarChar(50), sectionName.trim())
            .query(`
                IF NOT EXISTS (
                    SELECT 1 FROM dbo.SectionMasters
                    WHERE SchoolId = @SchoolId AND SectionName = @SectionName
                )
                    INSERT INTO dbo.SectionMasters (SchoolId, SectionName)
                    VALUES (@SchoolId, @SectionName);
                SELECT SectionMasterId
                FROM dbo.SectionMasters
                WHERE SchoolId = @SchoolId AND SectionName = @SectionName;
            `);
        const sectionMasterId = masterResult.recordset[0]?.SectionMasterId;
        if (!sectionMasterId) {
            return res.status(500).json({ success: false, message: 'Unable to prepare section master.' });
        }

        // Insert class mapping for the reusable section master.
        const result = await pool.request()
            .input('SchoolId', sql.Int, schoolId)
            .input('ClassId', sql.Int, parsedClassId)
            .input('StreamId', sql.Int, parsedStreamId)
            .input('SectionMasterId', sql.Int, sectionMasterId)
            .input('SectionName', sql.NVarChar(50), sectionName.trim())
            .query(`
                INSERT INTO dbo.Sections
                (
                    SchoolId,
                    ClassId,
                    StreamId,
                    SectionMasterId,
                    SectionName
                )
                OUTPUT INSERTED.*
                VALUES
                (
                    @SchoolId,
                    @ClassId,
                    @StreamId,
                    @SectionMasterId,
                    @SectionName
                )
            `);

        return res.status(201).json({
            success: true,
            message: "Section created successfully",
            section: result.recordset[0]
        });

    } catch (error) {

        console.error("Create Section Error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal Server Error"
        });

    }

};

const updateSection = async (req, res) => {
    try {
        const sectionId = Number(req.params.sectionId);
        const schoolId = req.user.schoolId;
        const sectionName = typeof req.body.sectionName === 'string' ? req.body.sectionName.trim() : '';

        if (!Number.isInteger(sectionId) || sectionId <= 0) {
            return res.status(400).json({ success: false, message: 'Invalid section ID.' });
        }
        if (!schoolId) {
            return res.status(403).json({ success: false, message: 'School not assigned to this account.' });
        }
        if (!sectionName) {
            return res.status(400).json({ success: false, message: 'Section name is required.' });
        }

        const result = await (await poolPromise).request()
            .input('SectionId', sql.Int, sectionId)
            .input('SchoolId', sql.Int, schoolId)
            .input('SectionName', sql.NVarChar(50), sectionName)
            .query(`
                IF EXISTS (
                    SELECT 1
                    FROM dbo.Sections CurrentSection
                    WHERE CurrentSection.SectionId = @SectionId
                      AND CurrentSection.SchoolId = @SchoolId
                      AND EXISTS (
                          SELECT 1
                          FROM dbo.Sections DuplicateSection
                          WHERE DuplicateSection.SchoolId = CurrentSection.SchoolId
                            AND DuplicateSection.ClassId = CurrentSection.ClassId
                            AND DuplicateSection.SectionName = @SectionName
                            AND DuplicateSection.SectionId <> CurrentSection.SectionId
                            AND (
                                DuplicateSection.StreamId = CurrentSection.StreamId
                                OR (DuplicateSection.StreamId IS NULL AND CurrentSection.StreamId IS NULL)
                            )
                      )
                )
                BEGIN
                    SELECT CAST(1 AS BIT) AS IsDuplicate;
                END
                ELSE
                BEGIN
                    UPDATE dbo.Sections
                    SET SectionName = @SectionName
                    OUTPUT INSERTED.SectionId, INSERTED.SectionName, INSERTED.ClassId, INSERTED.StreamId, INSERTED.IsActive
                    WHERE SectionId = @SectionId AND SchoolId = @SchoolId;
                END
            `);

        if (result.recordset[0]?.IsDuplicate) {
            return res.status(409).json({ success: false, message: 'A section with that name already exists in this class and stream.' });
        }
        if (!result.recordset.length) {
            return res.status(404).json({ success: false, message: 'Section not found in your school.' });
        }
        return res.status(200).json({ success: true, message: 'Section updated successfully.', section: result.recordset[0] });
    } catch (error) {
        console.error('Update Section Error:', error);
        if (error.number === 2601 || error.number === 2627) {
            return res.status(409).json({ success: false, message: 'A section with that name already exists in this class and stream.' });
        }
        return res.status(500).json({ success: false, message: 'Unable to update section.' });
    }
};


// GET SECTIONS
const getSections = async (req, res) => {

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
                    S.SectionId,
                    S.SectionMasterId,
                    S.SectionName,
                    S.ClassId,
                    S.StreamId,
                    C.ClassName,
                    ST.StreamName,
                    ST.IsActive AS StreamIsActive,
                    S.IsActive,
                    S.CreatedAt
                FROM dbo.Sections S
                INNER JOIN dbo.Classes C
                    ON S.ClassId = C.ClassId
                    AND S.SchoolId = C.SchoolId
                LEFT JOIN dbo.Streams ST
                    ON ST.StreamId = S.StreamId
                    AND ST.SchoolId = S.SchoolId
                WHERE S.SchoolId = @SchoolId
                ORDER BY C.DisplayOrder, ST.StreamName, S.SectionName
            `);

        return res.status(200).json({
            success: true,
            sections: result.recordset
        });

    } catch (error) {

        console.error("Get Sections Error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal Server Error"
        });

    }

};

const deactivateSection = async (req, res) => {
    try {
        const sectionId = parseInt(req.params.sectionId);
        const schoolId = req.user.schoolId;
        if (!sectionId) return res.status(400).json({ success: false, message: 'Invalid section ID.' });
        const pool = await poolPromise;
        const usage = await pool.request()
            .input('SectionId', sql.Int, sectionId)
            .input('SchoolId', sql.Int, schoolId)
            .query(`
                SELECT TOP 1 S.SectionId
                FROM dbo.Sections S
                WHERE S.SectionId = @SectionId AND S.SchoolId = @SchoolId
                  AND (
                    EXISTS (SELECT 1 FROM dbo.Students ST WHERE ST.SectionId = S.SectionId AND ST.SchoolId = S.SchoolId)
                    OR EXISTS (SELECT 1 FROM dbo.TeacherAssignments TA WHERE TA.SectionId = S.SectionId AND TA.SchoolId = S.SchoolId)
                    OR EXISTS (SELECT 1 FROM dbo.ExaminationSchedules ES WHERE ES.SectionId = S.SectionId AND ES.SchoolId = S.SchoolId)
                  );
            `);
        if (usage.recordset.length) {
            return res.status(409).json({
                success: false,
                message: 'This section is used by students, teacher assignments, or exam schedules. Resolve those records before deactivating it.'
            });
        }
        const result = await pool.request()
            .input('SectionId', sql.Int, sectionId)
            .input('SchoolId', sql.Int, schoolId)
            .query(`
                UPDATE dbo.Sections SET IsActive = 0
                WHERE SectionId = @SectionId AND SchoolId = @SchoolId;
                SELECT @@ROWCOUNT AS AffectedRows;
            `);
        if (result.recordset[0].AffectedRows === 0) {
            return res.status(404).json({ success: false, message: 'Section not found in this school.' });
        }
        return res.status(200).json({ success: true, message: 'Section removed successfully.' });
    } catch (error) {
        console.error('Deactivate Section Error:', error);
        return res.status(500).json({ success: false, message: 'Unable to remove section.' });
    }
};

const activateSection = async (req, res) => {
    try {
        const sectionId = Number(req.params.sectionId);
        const schoolId = req.user.schoolId;
        if (!Number.isInteger(sectionId) || sectionId <= 0) return res.status(400).json({ success: false, message: 'Invalid section ID.' });
        const result = await (await poolPromise).request()
            .input('SectionId', sql.Int, sectionId)
            .input('SchoolId', sql.Int, schoolId)
            .query(`
                UPDATE S
                SET IsActive = 1
                FROM dbo.Sections S
                INNER JOIN dbo.Classes C ON C.ClassId = S.ClassId AND C.SchoolId = S.SchoolId
                LEFT JOIN dbo.Streams Str ON Str.StreamId = S.StreamId AND Str.SchoolId = S.SchoolId
                WHERE S.SectionId = @SectionId AND S.SchoolId = @SchoolId AND S.IsActive = 0
                  AND C.IsActive = 1 AND (S.StreamId IS NULL OR Str.IsActive = 1);
                SELECT @@ROWCOUNT AS AffectedRows;
            `);
        if (!result.recordset[0].AffectedRows) {
            return res.status(404).json({ success: false, message: 'Inactive section not found or its class/stream is inactive.' });
        }
        return res.status(200).json({ success: true, message: 'Section reactivated successfully.' });
    } catch (error) {
        console.error('Activate Section Error:', error);
        return res.status(500).json({ success: false, message: 'Unable to reactivate section.' });
    }
};

module.exports = {
    createSection,
    updateSection,
    getSections,
    deactivateSection,
    activateSection
};