const { sql, poolPromise } = require('../config/db');

const setClassStructureSubjects = async (req, res) => {
    const classId = Number(req.params.classId);
    const schoolId = req.user.schoolId;
    const streamId = req.body.streamId == null || req.body.streamId === '' ? null : Number(req.body.streamId);
    const sectionId = Number(req.body.sectionId);
    const subjectMasterIds = req.body.subjectMasterIds;

    if (!Number.isInteger(classId) || classId <= 0 ||
        (streamId !== null && (!Number.isInteger(streamId) || streamId <= 0)) ||
        !Number.isInteger(sectionId) || sectionId <= 0) {
        return res.status(400).json({ success: false, message: 'Choose a valid class, stream, and section.' });
    }
    if (!schoolId) return res.status(403).json({ success: false, message: 'School not assigned to this account.' });
    if (!Array.isArray(subjectMasterIds) ||
        subjectMasterIds.some((id) => !Number.isInteger(Number(id)) || Number(id) <= 0)) {
        return res.status(400).json({ success: false, message: 'Choose valid subjects for this academic structure.' });
    }

    const ids = [...new Set(subjectMasterIds.map(Number))];
    let transaction;
    try {
        const pool = await poolPromise;
        transaction = new sql.Transaction(pool);
        await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);

        const classResult = await transaction.request()
            .input('ClassId', sql.Int, classId)
            .input('SchoolId', sql.Int, schoolId)
            .query(`
                SELECT C.ClassId
                FROM dbo.Classes C WITH (UPDLOCK, HOLDLOCK)
                WHERE C.ClassId = @ClassId AND C.SchoolId = @SchoolId AND C.IsActive = 1;
            `);
        if (!classResult.recordset.length) {
            await transaction.rollback();
            return res.status(404).json({ success: false, message: 'Active class not found in your school.' });
        }
        if (streamId === null) {
            const mappedStreams = await transaction.request()
                .input('ClassId', sql.Int, classId)
                .input('SchoolId', sql.Int, schoolId)
                .query(`
                    SELECT TOP 1 CS.StreamId
                    FROM dbo.ClassStreams CS
                    INNER JOIN dbo.Streams ST ON ST.StreamId = CS.StreamId AND ST.SchoolId = CS.SchoolId
                    WHERE CS.ClassId = @ClassId AND CS.SchoolId = @SchoolId AND ST.IsActive = 1;
                `);
            if (mappedStreams.recordset.length) {
                await transaction.rollback();
                return res.status(400).json({ success: false, message: 'Select a stream mapped to this class.' });
            }
        } else {
            const streamResult = await transaction.request()
                .input('ClassId', sql.Int, classId)
                .input('StreamId', sql.Int, streamId)
                .input('SchoolId', sql.Int, schoolId)
                .query(`
                    SELECT CS.StreamId
                    FROM dbo.ClassStreams CS
                    INNER JOIN dbo.Streams ST ON ST.StreamId = CS.StreamId AND ST.SchoolId = CS.SchoolId
                    WHERE CS.ClassId = @ClassId AND CS.SchoolId = @SchoolId
                      AND CS.StreamId = @StreamId AND ST.IsActive = 1;
                `);
            if (!streamResult.recordset.length) {
                await transaction.rollback();
                return res.status(400).json({ success: false, message: 'Select an active stream mapped to this class.' });
            }
        }

        const sectionResult = await transaction.request()
            .input('ClassId', sql.Int, classId)
            .input('StreamId', sql.Int, streamId)
            .input('SectionId', sql.Int, sectionId)
            .input('SchoolId', sql.Int, schoolId)
            .query(`
                SELECT S.SectionId
                FROM dbo.Sections S
                WHERE S.SectionId = @SectionId AND S.ClassId = @ClassId
                  AND S.SchoolId = @SchoolId AND S.IsActive = 1
                  AND ((S.StreamId = @StreamId) OR (S.StreamId IS NULL AND @StreamId IS NULL));
            `);
        if (!sectionResult.recordset.length) {
            await transaction.rollback();
            return res.status(400).json({ success: false, message: 'Choose an active section belonging to the selected class and stream.' });
        }

        const subjectRequest = transaction.request().input('SchoolId', sql.Int, schoolId);
        const subjectParameters = ids.map((id, index) => {
            subjectRequest.input(`Master${index}`, sql.Int, id);
            return `@Master${index}`;
        });
        const validSubjects = await subjectRequest.query(`
            SELECT COUNT(*) AS Total
            FROM dbo.SubjectMasters
            WHERE SchoolId = @SchoolId AND IsActive = 1
              AND SubjectMasterId IN (${subjectParameters.join(', ')});
        `);
        if (validSubjects.recordset[0].Total !== ids.length) {
            await transaction.rollback();
            return res.status(400).json({ success: false, message: 'One or more selected subjects are inactive or belong to another school.' });
        }

        const scopeRequest = transaction.request()
            .input('ClassId', sql.Int, classId)
            .input('StreamId', sql.Int, streamId)
            .input('SectionId', sql.Int, sectionId)
            .input('SchoolId', sql.Int, schoolId);
        const removalFilter = ids.length
            ? `AND SubjectMasterId NOT IN (${ids.map((id, index) => {
                scopeRequest.input(`Selected${index}`, sql.Int, id);
                return `@Selected${index}`;
            }).join(', ')})`
            : '';
        await scopeRequest.query(`
            UPDATE dbo.Subjects
            SET IsActive = 0
            WHERE ClassId = @ClassId AND SchoolId = @SchoolId
              AND ((StreamId = @StreamId) OR (StreamId IS NULL AND @StreamId IS NULL))
              AND SectionId = @SectionId AND IsActive = 1
              ${removalFilter};
        `);

        for (const id of ids) {
            await transaction.request()
                .input('ClassId', sql.Int, classId)
                .input('StreamId', sql.Int, streamId)
                .input('SectionId', sql.Int, sectionId)
                .input('SchoolId', sql.Int, schoolId)
                .input('MasterId', sql.Int, id)
                .query(`
                    IF EXISTS (
                        SELECT 1 FROM dbo.Subjects WITH (UPDLOCK, HOLDLOCK)
                        WHERE ClassId = @ClassId AND SchoolId = @SchoolId
                          AND ((StreamId = @StreamId) OR (StreamId IS NULL AND @StreamId IS NULL))
                          AND SectionId = @SectionId AND SubjectMasterId = @MasterId
                    )
                        UPDATE dbo.Subjects SET IsActive = 1
                        WHERE ClassId = @ClassId AND SchoolId = @SchoolId
                          AND ((StreamId = @StreamId) OR (StreamId IS NULL AND @StreamId IS NULL))
                          AND SectionId = @SectionId AND SubjectMasterId = @MasterId;
                    ELSE
                        INSERT INTO dbo.Subjects
                            (SchoolId, ClassId, StreamId, SectionId, SubjectMasterId, SubjectName, SubjectCode, MaximumMarks)
                        SELECT @SchoolId, @ClassId, @StreamId, @SectionId,
                               M.SubjectMasterId, M.SubjectName, M.SubjectCode, M.MaximumMarks
                        FROM dbo.SubjectMasters M
                        WHERE M.SubjectMasterId = @MasterId AND M.SchoolId = @SchoolId AND M.IsActive = 1;
                `);
        }

        await transaction.commit();
        return res.status(200).json({ success: true, message: 'Academic structure subjects saved successfully.' });
    } catch (error) {
        if (transaction && !transaction._aborted) {
            try { await transaction.rollback(); } catch (rollbackError) { console.error('Save academic structure rollback error:', rollbackError); }
        }
        console.error('Save Academic Structure Error:', error);
        return res.status(500).json({ success: false, message: 'Unable to save academic structure subjects.' });
    }
};

const setClassSections = async (req, res) => {
    const classId = Number(req.params.classId);
    const schoolId = req.user.schoolId;
    const mappings = req.body.mappings;
    if (!Number.isInteger(classId) || classId <= 0) return res.status(400).json({ success: false, message: 'Invalid class ID.' });
    if (!schoolId) return res.status(403).json({ success: false, message: 'School not assigned to this account.' });
    if (!Array.isArray(mappings)) return res.status(400).json({ success: false, message: 'Choose the sections for this class.' });
    const normalized = mappings.map((item) => ({
        sectionMasterId: Number(item.sectionMasterId),
        streamId: item.streamId == null || item.streamId === '' ? null : Number(item.streamId)
    }));
    if (normalized.some((item) => !Number.isInteger(item.sectionMasterId) || item.sectionMasterId <= 0 ||
        (item.streamId !== null && (!Number.isInteger(item.streamId) || item.streamId <= 0)))) {
        return res.status(400).json({ success: false, message: 'One or more section mappings are invalid.' });
    }
    const mappingKeys = normalized.map((item) => `${item.sectionMasterId}:${item.streamId ?? 'none'}`);
    if (new Set(mappingKeys).size !== mappingKeys.length) {
        return res.status(400).json({ success: false, message: 'The same section cannot be selected more than once for the same stream.' });
    }

    let transaction;
    try {
        const pool = await poolPromise;
        transaction = new sql.Transaction(pool);
        await transaction.begin();
        const activeClass = await transaction.request()
            .input('ClassId', sql.Int, classId)
            .input('SchoolId', sql.Int, schoolId)
            .query('SELECT ClassId FROM dbo.Classes WHERE ClassId = @ClassId AND SchoolId = @SchoolId AND IsActive = 1;');
        if (!activeClass.recordset.length) {
            await transaction.rollback();
            return res.status(404).json({ success: false, message: 'Active class not found in your school.' });
        }

        for (const item of normalized) {
            const request = transaction.request()
                .input('ClassId', sql.Int, classId)
                .input('SchoolId', sql.Int, schoolId)
                .input('MasterId', sql.Int, item.sectionMasterId)
                .input('StreamId', sql.Int, item.streamId);
            const valid = await request.query(`
                SELECT M.SectionMasterId
                FROM dbo.SectionMasters M
                WHERE M.SectionMasterId = @MasterId AND M.SchoolId = @SchoolId AND M.IsActive = 1
                  AND (
                    @StreamId IS NULL OR EXISTS (
                      SELECT 1 FROM dbo.ClassStreams CS
                      INNER JOIN dbo.Streams ST ON ST.StreamId = CS.StreamId AND ST.SchoolId = CS.SchoolId AND ST.IsActive = 1
                      WHERE CS.ClassId = @ClassId AND CS.SchoolId = @SchoolId AND CS.StreamId = @StreamId
                    ) OR EXISTS (
                      SELECT 1 FROM dbo.Sections ExistingSection
                      WHERE ExistingSection.ClassId = @ClassId
                        AND ExistingSection.SchoolId = @SchoolId
                        AND ExistingSection.SectionMasterId = @MasterId
                        AND ExistingSection.StreamId = @StreamId
                    )
                  );
            `);
            if (!valid.recordset.length) {
                await transaction.rollback();
                return res.status(400).json({ success: false, message: 'Choose active section masters and streams mapped to this class.' });
            }
        }

        const existing = await transaction.request()
            .input('ClassId', sql.Int, classId)
            .input('SchoolId', sql.Int, schoolId)
            .query('SELECT SectionMasterId, StreamId FROM dbo.Sections WHERE ClassId = @ClassId AND SchoolId = @SchoolId;');
        for (const row of existing.recordset) {
            const keep = normalized.some((item) =>
                item.sectionMasterId === row.SectionMasterId &&
                (item.streamId === null ? row.StreamId === null : item.streamId === row.StreamId)
            );
            if (!keep) {
                await transaction.request()
                    .input('ClassId', sql.Int, classId)
                    .input('SchoolId', sql.Int, schoolId)
                    .input('MasterId', sql.Int, row.SectionMasterId)
                    .input('StreamId', sql.Int, row.StreamId)
                    .query(`
                        UPDATE dbo.Sections SET IsActive = 0
                        WHERE ClassId = @ClassId AND SchoolId = @SchoolId
                          AND SectionMasterId = @MasterId
                          AND ((StreamId = @StreamId) OR (StreamId IS NULL AND @StreamId IS NULL));
                    `);
            }
        }

        for (const item of normalized) {
            await transaction.request()
                .input('ClassId', sql.Int, classId)
                .input('SchoolId', sql.Int, schoolId)
                .input('MasterId', sql.Int, item.sectionMasterId)
                .input('StreamId', sql.Int, item.streamId)
                .query(`
                    IF EXISTS (
                        SELECT 1 FROM dbo.Sections
                        WHERE ClassId = @ClassId AND SchoolId = @SchoolId
                          AND SectionMasterId = @MasterId
                          AND ((StreamId = @StreamId) OR (StreamId IS NULL AND @StreamId IS NULL))
                    )
                        UPDATE dbo.Sections
                        SET IsActive = CASE
                            WHEN @StreamId IS NULL OR EXISTS (
                                SELECT 1 FROM dbo.Streams ST
                                WHERE ST.StreamId = @StreamId AND ST.SchoolId = @SchoolId AND ST.IsActive = 1
                            ) THEN 1 ELSE IsActive END
                        WHERE ClassId = @ClassId AND SchoolId = @SchoolId
                          AND SectionMasterId = @MasterId
                          AND ((StreamId = @StreamId) OR (StreamId IS NULL AND @StreamId IS NULL));
                    ELSE
                        INSERT INTO dbo.Sections (SchoolId, ClassId, StreamId, SectionMasterId, SectionName)
                        SELECT @SchoolId, @ClassId, @StreamId, M.SectionMasterId, M.SectionName
                        FROM dbo.SectionMasters M
                        WHERE M.SectionMasterId = @MasterId AND M.SchoolId = @SchoolId AND M.IsActive = 1;
                `);
        }

        await transaction.commit();
        return res.status(200).json({ success: true, message: 'Class sections mapped successfully.' });
    } catch (error) {
        if (transaction && !transaction._aborted) {
            try { await transaction.rollback(); } catch (rollbackError) { console.error('Map class sections rollback error:', rollbackError); }
        }
        console.error('Map Class Sections Error:', error);
        return res.status(500).json({ success: false, message: 'Unable to map sections to this class.' });
    }
};

const setClassSubjects = async (req, res) => {
    const classId = Number(req.params.classId);
    const schoolId = req.user.schoolId;
    const subjectMasterIds = req.body.subjectMasterIds;
    if (!Number.isInteger(classId) || classId <= 0) return res.status(400).json({ success: false, message: 'Invalid class ID.' });
    if (!schoolId) return res.status(403).json({ success: false, message: 'School not assigned to this account.' });
    if (!Array.isArray(subjectMasterIds) || subjectMasterIds.some((id) => !Number.isInteger(Number(id)) || Number(id) <= 0)) {
        return res.status(400).json({ success: false, message: 'Choose valid subjects for this class.' });
    }
    const ids = [...new Set(subjectMasterIds.map(Number))];
    let transaction;
    try {
        const pool = await poolPromise;
        transaction = new sql.Transaction(pool);
        await transaction.begin();
        const activeClass = await transaction.request()
            .input('ClassId', sql.Int, classId)
            .input('SchoolId', sql.Int, schoolId)
            .query('SELECT ClassId FROM dbo.Classes WHERE ClassId = @ClassId AND SchoolId = @SchoolId AND IsActive = 1;');
        if (!activeClass.recordset.length) {
            await transaction.rollback();
            return res.status(404).json({ success: false, message: 'Active class not found in your school.' });
        }
        if (ids.length) {
            const request = transaction.request().input('SchoolId', sql.Int, schoolId);
            const placeholders = ids.map((id, index) => {
                request.input(`Master${index}`, sql.Int, id);
                return `@Master${index}`;
            });
            const valid = await request.query(`
                SELECT COUNT(*) AS Total
                FROM dbo.SubjectMasters
                WHERE SchoolId = @SchoolId AND IsActive = 1 AND SubjectMasterId IN (${placeholders.join(', ')});
            `);
            if (valid.recordset[0].Total !== ids.length) {
                await transaction.rollback();
                return res.status(400).json({ success: false, message: 'One or more selected subjects are inactive or belong to another school.' });
            }
        }
        const existing = await transaction.request()
            .input('ClassId', sql.Int, classId)
            .input('SchoolId', sql.Int, schoolId)
            .query('SELECT SubjectMasterId FROM dbo.Subjects WHERE ClassId = @ClassId AND SchoolId = @SchoolId AND StreamId IS NULL AND SectionId IS NULL;');
        for (const row of existing.recordset) {
            if (!ids.includes(row.SubjectMasterId)) {
                await transaction.request()
                    .input('ClassId', sql.Int, classId)
                    .input('SchoolId', sql.Int, schoolId)
                    .input('MasterId', sql.Int, row.SubjectMasterId)
                    .query('UPDATE dbo.Subjects SET IsActive = 0 WHERE ClassId = @ClassId AND SchoolId = @SchoolId AND SubjectMasterId = @MasterId AND StreamId IS NULL AND SectionId IS NULL;');
            }
        }
        for (const id of ids) {
            await transaction.request()
                .input('ClassId', sql.Int, classId)
                .input('SchoolId', sql.Int, schoolId)
                .input('MasterId', sql.Int, id)
                .query(`
                    IF EXISTS (SELECT 1 FROM dbo.Subjects WHERE ClassId = @ClassId AND SchoolId = @SchoolId AND SubjectMasterId = @MasterId AND StreamId IS NULL AND SectionId IS NULL)
                        UPDATE dbo.Subjects SET IsActive = 1
                        WHERE ClassId = @ClassId AND SchoolId = @SchoolId AND SubjectMasterId = @MasterId AND StreamId IS NULL AND SectionId IS NULL;
                    ELSE
                        INSERT INTO dbo.Subjects (SchoolId, ClassId, StreamId, SectionId, SubjectMasterId, SubjectName, SubjectCode, MaximumMarks)
                        SELECT @SchoolId, @ClassId, NULL, NULL, M.SubjectMasterId, M.SubjectName, M.SubjectCode, M.MaximumMarks
                        FROM dbo.SubjectMasters M
                        WHERE M.SubjectMasterId = @MasterId AND M.SchoolId = @SchoolId AND M.IsActive = 1;
                `);
        }
        await transaction.commit();
        return res.status(200).json({ success: true, message: 'Class subjects mapped successfully.' });
    } catch (error) {
        if (transaction && !transaction._aborted) {
            try { await transaction.rollback(); } catch (rollbackError) { console.error('Map class subjects rollback error:', rollbackError); }
        }
        console.error('Map Class Subjects Error:', error);
        return res.status(500).json({ success: false, message: 'Unable to map subjects to this class.' });
    }
};

module.exports = { setClassSections, setClassSubjects, setClassStructureSubjects };
