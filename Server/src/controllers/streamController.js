const { sql, poolPromise } = require('../config/db');

const createStream = async (req, res) => {
    try {
        const schoolId = req.user.schoolId;
        const streamName = typeof req.body.streamName === 'string' ? req.body.streamName.trim() : '';
        if (!schoolId) return res.status(403).json({ success: false, message: 'School not assigned to this account.' });
        if (!streamName) return res.status(400).json({ success: false, message: 'Stream name is required.' });

        const result = await (await poolPromise).request()
            .input('SchoolId', sql.Int, schoolId)
            .input('StreamName', sql.NVarChar(100), streamName)
            .query(`
                INSERT INTO dbo.Streams (SchoolId, StreamName)
                OUTPUT INSERTED.*
                VALUES (@SchoolId, @StreamName);
            `);
        return res.status(201).json({ success: true, message: 'Stream created successfully.', stream: result.recordset[0] });
    } catch (error) {
        console.error('Create Stream Error:', error);
        if (error.number === 2601 || error.number === 2627) {
            return res.status(409).json({ success: false, message: 'This stream already exists in your school.' });
        }
        return res.status(500).json({ success: false, message: 'Unable to create stream.' });
    }
};

const getStreams = async (req, res) => {
    try {
        const schoolId = req.user.schoolId;
        if (!schoolId) return res.status(403).json({ success: false, message: 'School not assigned to this account.' });
        const result = await (await poolPromise).request()
            .input('SchoolId', sql.Int, schoolId)
            .query(`
                SELECT StreamId, StreamName, IsActive, CreatedAt
                FROM dbo.Streams
                WHERE SchoolId = @SchoolId
                ORDER BY StreamName;

                SELECT CS.ClassId, CS.StreamId, C.ClassName
                FROM dbo.ClassStreams CS
                INNER JOIN dbo.Classes C ON C.ClassId = CS.ClassId AND C.SchoolId = CS.SchoolId
                WHERE CS.SchoolId = @SchoolId
                ORDER BY C.DisplayOrder, C.ClassName, CS.StreamId;
            `);
        return res.status(200).json({ success: true, streams: result.recordsets[0], classStreams: result.recordsets[1] });
    } catch (error) {
        console.error('Get Streams Error:', error);
        return res.status(500).json({ success: false, message: 'Unable to load streams.' });
    }
};

const updateStream = async (req, res) => {
    try {
        const streamId = Number(req.params.streamId);
        const schoolId = req.user.schoolId;
        const streamName = typeof req.body.streamName === 'string' ? req.body.streamName.trim() : '';
        if (!Number.isInteger(streamId) || streamId <= 0) return res.status(400).json({ success: false, message: 'Invalid stream ID.' });
        if (!schoolId) return res.status(403).json({ success: false, message: 'School not assigned to this account.' });
        if (!streamName) return res.status(400).json({ success: false, message: 'Stream name is required.' });

        const result = await (await poolPromise).request()
            .input('StreamId', sql.Int, streamId)
            .input('SchoolId', sql.Int, schoolId)
            .input('StreamName', sql.NVarChar(100), streamName)
            .query(`
                UPDATE dbo.Streams
                SET StreamName = @StreamName
                OUTPUT INSERTED.*
                WHERE StreamId = @StreamId AND SchoolId = @SchoolId;
            `);
        if (result.recordset.length === 0) return res.status(404).json({ success: false, message: 'Stream not found in your school.' });
        return res.status(200).json({ success: true, message: 'Stream updated successfully.', stream: result.recordset[0] });
    } catch (error) {
        console.error('Update Stream Error:', error);
        if (error.number === 2601 || error.number === 2627) {
            return res.status(409).json({ success: false, message: 'This stream already exists in your school.' });
        }
        return res.status(500).json({ success: false, message: 'Unable to update stream.' });
    }
};

const setStreamActive = async (req, res, active) => {
    try {
        const streamId = Number(req.params.streamId);
        const schoolId = req.user.schoolId;
        if (!Number.isInteger(streamId) || streamId <= 0) return res.status(400).json({ success: false, message: 'Invalid stream ID.' });
        if (!schoolId) return res.status(403).json({ success: false, message: 'School not assigned to this account.' });

        if (!active) {
            const usage = await (await poolPromise).request()
                .input('StreamId', sql.Int, streamId)
                .input('SchoolId', sql.Int, schoolId)
                .query(`
                    SELECT TOP 1 S.SectionId
                    FROM dbo.Sections S
                    WHERE S.StreamId = @StreamId AND S.SchoolId = @SchoolId
                      AND (
                        EXISTS (SELECT 1 FROM dbo.Students ST WHERE ST.SectionId = S.SectionId AND ST.SchoolId = S.SchoolId)
                        OR EXISTS (SELECT 1 FROM dbo.TeacherAssignments TA WHERE TA.SectionId = S.SectionId AND TA.SchoolId = S.SchoolId)
                        OR EXISTS (SELECT 1 FROM dbo.ExaminationSchedules ES WHERE ES.SectionId = S.SectionId AND ES.SchoolId = S.SchoolId)
                      );
                `);
            if (usage.recordset.length) {
                return res.status(409).json({
                    success: false,
                    message: 'This stream has sections used by students, teacher assignments, or exam schedules. Resolve those records before deactivating it.'
                });
            }
        }

        const result = await (await poolPromise).request()
            .input('StreamId', sql.Int, streamId)
            .input('SchoolId', sql.Int, schoolId)
            .input('IsActive', sql.Bit, active)
            .query(`
                UPDATE dbo.Streams
                SET IsActive = @IsActive
                WHERE StreamId = @StreamId AND SchoolId = @SchoolId AND IsActive <> @IsActive;
                SELECT @@ROWCOUNT AS AffectedRows;
            `);
        if (result.recordset[0].AffectedRows === 0) {
            return res.status(404).json({ success: false, message: `${active ? 'Inactive' : 'Active'} stream not found in your school.` });
        }
        return res.status(200).json({
            success: true,
            message: active ? 'Stream reactivated successfully.' : 'Stream deactivated. Existing records are preserved.'
        });
    } catch (error) {
        console.error(`${active ? 'Activate' : 'Deactivate'} Stream Error:`, error);
        return res.status(500).json({ success: false, message: `Unable to ${active ? 'reactivate' : 'deactivate'} stream.` });
    }
};

const deactivateStream = (req, res) => setStreamActive(req, res, false);
const activateStream = (req, res) => setStreamActive(req, res, true);

const setClassStreams = async (req, res) => {
    const classId = Number(req.params.classId);
    const schoolId = req.user.schoolId;
    const streamIds = req.body.streamIds;
    if (!Number.isInteger(classId) || classId <= 0) return res.status(400).json({ success: false, message: 'Invalid class ID.' });
    if (!schoolId) return res.status(403).json({ success: false, message: 'School not assigned to this account.' });
    if (!Array.isArray(streamIds) || streamIds.some((id) => !Number.isInteger(Number(id)) || Number(id) <= 0)) {
        return res.status(400).json({ success: false, message: 'Select zero or more valid streams.' });
    }

    const selectedIds = [...new Set(streamIds.map(Number))];
    let transaction;
    try {
        const pool = await poolPromise;
        transaction = new sql.Transaction(pool);
        await transaction.begin();

        const classResult = await transaction.request()
            .input('ClassId', sql.Int, classId)
            .input('SchoolId', sql.Int, schoolId)
            .query('SELECT ClassId FROM dbo.Classes WHERE ClassId = @ClassId AND SchoolId = @SchoolId AND IsActive = 1');
        if (!classResult.recordset.length) {
            await transaction.rollback();
            return res.status(404).json({ success: false, message: 'Active class not found in your school.' });
        }

        if (selectedIds.length) {
            const request = transaction.request().input('SchoolId', sql.Int, schoolId);
            request.input('ClassId', sql.Int, classId);
            const placeholders = selectedIds.map((id, index) => {
                request.input(`StreamId${index}`, sql.Int, id);
                return `@StreamId${index}`;
            });
            const validStreams = await request.query(`
                SELECT COUNT(*) AS Count
                FROM dbo.Streams ST
                WHERE ST.SchoolId = @SchoolId
                  AND ST.StreamId IN (${placeholders.join(', ')})
                  AND (
                      ST.IsActive = 1 OR EXISTS (
                          SELECT 1 FROM dbo.ClassStreams CS
                          WHERE CS.SchoolId = ST.SchoolId
                            AND CS.ClassId = @ClassId
                            AND CS.StreamId = ST.StreamId
                      )
                  );
            `);
            if (validStreams.recordset[0].Count !== selectedIds.length) {
                await transaction.rollback();
                return res.status(400).json({ success: false, message: 'One or more selected streams are inactive or belong to another school.' });
            }
        }

        const existing = await transaction.request()
            .input('ClassId', sql.Int, classId)
            .input('SchoolId', sql.Int, schoolId)
            .query(`
                SELECT CS.StreamId
                FROM dbo.ClassStreams CS
                WHERE CS.ClassId = @ClassId AND CS.SchoolId = @SchoolId
                  AND EXISTS (
                      SELECT 1 FROM dbo.Sections S
                      WHERE S.SchoolId = CS.SchoolId AND S.ClassId = CS.ClassId
                        AND S.StreamId = CS.StreamId
                  );
            `);
        const usedStreamIds = existing.recordset.map((row) => row.StreamId);
        if (usedStreamIds.some((id) => !selectedIds.includes(id))) {
            await transaction.rollback();
            return res.status(409).json({ success: false, message: 'A stream with existing sections cannot be unmapped. Keep it selected to preserve section and student history.' });
        }

        const mappingRequest = transaction.request()
            .input('ClassId', sql.Int, classId)
            .input('SchoolId', sql.Int, schoolId);
        const removeCondition = selectedIds.length
            ? `AND StreamId NOT IN (${selectedIds.map((_, index) => {
                mappingRequest.input(`KeepStreamId${index}`, sql.Int, selectedIds[index]);
                return `@KeepStreamId${index}`;
            }).join(', ')})`
            : '';
        await mappingRequest.query(`
            DELETE FROM dbo.ClassStreams
            WHERE ClassId = @ClassId AND SchoolId = @SchoolId ${removeCondition};
        `);

        for (const streamId of selectedIds) {
            await transaction.request()
                .input('ClassId', sql.Int, classId)
                .input('SchoolId', sql.Int, schoolId)
                .input('StreamId', sql.Int, streamId)
                .query(`
                    IF NOT EXISTS (
                        SELECT 1 FROM dbo.ClassStreams
                        WHERE SchoolId = @SchoolId AND ClassId = @ClassId AND StreamId = @StreamId
                    )
                        INSERT INTO dbo.ClassStreams (SchoolId, ClassId, StreamId)
                        VALUES (@SchoolId, @ClassId, @StreamId);
                `);
        }

        await transaction.commit();
        return res.status(200).json({ success: true, message: 'Class streams updated successfully.' });
    } catch (error) {
        if (transaction && !transaction._aborted) {
            try { await transaction.rollback(); } catch (rollbackError) {
                console.error('Set Class Streams Rollback Error:', rollbackError);
            }
        }
        console.error('Set Class Streams Error:', error);
        return res.status(500).json({ success: false, message: 'Unable to update class streams.' });
    }
};

module.exports = {
    createStream,
    getStreams,
    updateStream,
    deactivateStream,
    activateStream,
    setClassStreams
};
