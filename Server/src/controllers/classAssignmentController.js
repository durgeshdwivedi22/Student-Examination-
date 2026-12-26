const { sql, poolPromise } = require('../config/db');

const isPositiveId = (value) =>
    Number.isInteger(Number(value)) && Number(value) > 0;

const nullableId = (value) =>
    value == null || value === '' ? null : Number(value);


// ======================================================
// GET CLASS ASSIGNMENTS
// ======================================================

const getAssignments = async (req, res) => {
    try {
        const schoolId = req.user.schoolId;

        if (!schoolId) {
            return res.status(403).json({
                success: false,
                message: 'School not assigned to this account.'
            });
        }

        const pool = await poolPromise;

        const result = await pool.request()
            .input('SchoolId', sql.Int, schoolId)
            .query(`
                SELECT
                    C.ClassId,
                    C.ClassName,
                    SU.StreamId,
                    ST.StreamName,
                    SU.SectionId,
                    S.SectionMasterId,
                    S.SectionName,
                    SU.SubjectId,
                    SU.SubjectMasterId,
                    SU.SubjectName,
                    SU.SubjectCode

                FROM dbo.Subjects SU

                INNER JOIN dbo.Classes C
                    ON C.ClassId = SU.ClassId
                    AND C.SchoolId = SU.SchoolId

                LEFT JOIN dbo.Streams ST
                    ON ST.StreamId = SU.StreamId
                    AND ST.SchoolId = SU.SchoolId

                LEFT JOIN dbo.Sections S
                    ON S.SectionId = SU.SectionId
                    AND S.ClassId = SU.ClassId
                    AND S.SchoolId = SU.SchoolId

                WHERE SU.SchoolId = @SchoolId
                  AND SU.IsActive = 1
                  AND C.IsActive = 1
                  AND (
                      SU.SectionId IS NULL
                      OR S.IsActive = 1
                  )

                ORDER BY
                    C.DisplayOrder,
                    C.ClassName,
                    ST.StreamName,
                    S.SectionName,
                    SU.SubjectName;
            `);

        return res.status(200).json({
            success: true,
            assignments: result.recordset
        });

    } catch (error) {
        console.error('Get Class Assignments Error:', error);

        return res.status(500).json({
            success: false,
            message: 'Unable to load class assignments.'
        });
    }
};


// ======================================================
// VALIDATE ASSIGNMENT GROUPS
// ======================================================

const validateAssignmentGroups = (groups) => {

    if (!Array.isArray(groups) || groups.length < 1 || groups.length > 100) {
        return 'Add between 1 and 100 assignment groups.';
    }

    const targets = new Set();
    const selectedScopes = [];

    for (const group of groups) {

        if (!group || typeof group !== 'object') {
            return 'Each assignment group must contain valid selections.';
        }

        const scope = group.scope;
        const streamId = nullableId(group.streamId);
        const sectionMasterIds = group.sectionMasterIds;
        const subjectMasterIds = group.subjectMasterIds;

        if (!isPositiveId(group.classId)) {
            return 'Choose a valid class for each assignment group.';
        }

        if (streamId !== null &&
            (!Number.isInteger(streamId) || streamId <= 0)) {
            return 'Choose a valid stream.';
        }

        if (!['class', 'stream', 'sections'].includes(scope)) {
            return 'Choose a valid assignment level.';
        }

        if (
            scope === 'class' &&
            (
                streamId !== null ||
                !Array.isArray(sectionMasterIds) ||
                sectionMasterIds.length
            )
        ) {
            return 'Class-wide assignments cannot include a stream or sections.';
        }

        if (
            scope === 'stream' &&
            (
                streamId === null ||
                !Array.isArray(sectionMasterIds) ||
                sectionMasterIds.length
            )
        ) {
            return 'Choose one stream for a stream-wide assignment; sections are not used at this level.';
        }

        if (
            scope === 'sections' &&
            (
                !Array.isArray(sectionMasterIds) ||
                sectionMasterIds.length < 1 ||
                sectionMasterIds.length > 100 ||
                sectionMasterIds.some((id) => !isPositiveId(id))
            )
        ) {
            return 'Choose one or more valid sections for a section assignment.';
        }

        if (
            scope === 'sections' &&
            new Set(sectionMasterIds.map(Number)).size !== sectionMasterIds.length
        ) {
            return 'A section cannot be repeated in the same assignment group.';
        }

        if (
            !Array.isArray(subjectMasterIds) ||
            subjectMasterIds.length < 1 ||
            subjectMasterIds.length > 100 ||
            subjectMasterIds.some((id) => !isPositiveId(id))
        ) {
            return 'Choose one or more valid subjects for each assignment group.';
        }

        const distinctSubjectIds = [
            ...new Set(subjectMasterIds.map(Number))
        ];

        if (distinctSubjectIds.length !== subjectMasterIds.length) {
            return 'A subject cannot be repeated in the same assignment group.';
        }

        const currentScopes = scope === 'sections'
            ? sectionMasterIds.map((sectionMasterId) => ({
                classId: Number(group.classId),
                scope,
                streamId,
                sectionMasterId: Number(sectionMasterId),
                subjectMasterIds: distinctSubjectIds
            }))
            : [{
                classId: Number(group.classId),
                scope,
                streamId,
                sectionMasterId: null,
                subjectMasterIds: distinctSubjectIds
            }];

        for (const current of currentScopes) {

            const conflicts = selectedScopes.some((existing) => {

                if (
                    existing.classId !== current.classId ||
                    !existing.subjectMasterIds.some(
                        (id) => current.subjectMasterIds.includes(id)
                    )
                ) {
                    return false;
                }

                if (
                    existing.scope === 'class' ||
                    current.scope === 'class'
                ) {
                    return true;
                }

                if (existing.streamId !== current.streamId) {
                    return false;
                }

                if (
                    existing.scope === 'stream' ||
                    current.scope === 'stream'
                ) {
                    return true;
                }

                return existing.sectionMasterId === current.sectionMasterId;
            });

            if (conflicts) {
                return 'The same subject cannot be assigned at overlapping class, stream, and section levels. Assign it at only one applicable level.';
            }

            selectedScopes.push(current);
        }

        const targetKey =
            `${Number(group.classId)}:${streamId ?? 'none'}:${scope === 'sections'
                ? sectionMasterIds.map(Number).sort((a, b) => a - b).join(',')
                : scope}`;

        if (targets.has(targetKey)) {
            return 'The same class, stream, and section scope appears more than once. Combine its subjects into one group.';
        }

        targets.add(targetKey);
    }

    return null;
};


// ======================================================
// SAVE CLASS ASSIGNMENTS
// ======================================================

const saveAssignments = async (req, res) => {

    const schoolId = req.user.schoolId;
    const body = req.body || {};
    const groups = body.assignments;

    if (!schoolId) {
        return res.status(403).json({
            success: false,
            message: 'School not assigned to this account.'
        });
    }

    const validationError = validateAssignmentGroups(groups);

    if (validationError) {
        return res.status(400).json({
            success: false,
            message: validationError
        });
    }

    let transaction;

    try {

        const pool = await poolPromise;

        transaction = new sql.Transaction(pool);

        await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);

        const sectionTargets = new Set();
        const scopeTargets = [];

        for (const group of groups) {

            const classId = Number(group.classId);
            const streamId = nullableId(group.streamId);

            const classResult = await transaction.request()
                .input('ClassId', sql.Int, classId)
                .input('SchoolId', sql.Int, schoolId)
                .query(`
                    SELECT ClassId
                    FROM dbo.Classes WITH (UPDLOCK, HOLDLOCK)
                    WHERE ClassId = @ClassId
                      AND SchoolId = @SchoolId
                      AND IsActive = 1;
                `);

            const classRecord = classResult.recordset[0];

            if (!classRecord) {
                await transaction.rollback();

                return res.status(400).json({
                    success: false,
                    message: 'One or more selected classes are inactive or belong to another school.'
                });
            }

            if (streamId !== null) {

                const stream = await transaction.request()
                    .input('StreamId', sql.Int, streamId)
                    .input('SchoolId', sql.Int, schoolId)
                    .query(`
                        SELECT StreamId
                        FROM dbo.Streams
                        WHERE StreamId = @StreamId
                          AND SchoolId = @SchoolId
                          AND IsActive = 1;
                    `);

                if (!stream.recordset.length) {
                    await transaction.rollback();

                    return res.status(400).json({
                        success: false,
                        message: 'A selected stream is inactive or belongs to another school.'
                    });
                }

                await transaction.request()
                    .input('ClassId', sql.Int, classId)
                    .input('SchoolId', sql.Int, schoolId)
                    .input('StreamId', sql.Int, streamId)
                    .query(`
                        IF NOT EXISTS (
                            SELECT 1
                            FROM dbo.ClassStreams WITH (UPDLOCK, HOLDLOCK)
                            WHERE SchoolId = @SchoolId
                              AND ClassId = @ClassId
                              AND StreamId = @StreamId
                        )
                        INSERT INTO dbo.ClassStreams
                            (SchoolId, ClassId, StreamId)
                        VALUES
                            (@SchoolId, @ClassId, @StreamId);
                    `);

            } else if (group.scope === 'sections') {

                const classStreams = await transaction.request()
                    .input('ClassId', sql.Int, classId)
                    .input('SchoolId', sql.Int, schoolId)
                    .query(`
                        SELECT TOP 1 CS.StreamId
                        FROM dbo.ClassStreams CS
                        INNER JOIN dbo.Streams ST
                            ON ST.StreamId = CS.StreamId
                            AND ST.SchoolId = CS.SchoolId
                        WHERE CS.ClassId = @ClassId
                          AND CS.SchoolId = @SchoolId
                          AND ST.IsActive = 1;
                    `);

                if (classStreams.recordset.length) {
                    await transaction.rollback();

                    return res.status(400).json({
                        success: false,
                        message: 'Choose a stream for this class before assigning sections.'
                    });
                }
            }

            const subjectMasterIds = [
                ...new Set(group.subjectMasterIds.map(Number))
            ];

            const subjectRequest = transaction.request()
                .input('SchoolId', sql.Int, schoolId);

            const subjectParameters = subjectMasterIds.map((id, index) => {
                subjectRequest.input(`SubjectMaster${index}`, sql.Int, id);
                return `@SubjectMaster${index}`;
            });

            const validSubjects = await subjectRequest.query(`
                SELECT
                    SubjectMasterId,
                    SubjectName,
                    SubjectCode,
                    MaximumMarks
                FROM dbo.SubjectMasters
                WHERE SchoolId = @SchoolId
                  AND IsActive = 1
                  AND SubjectMasterId IN (${subjectParameters.join(', ')});
            `);

            if (validSubjects.recordset.length !== subjectMasterIds.length) {
                await transaction.rollback();

                return res.status(400).json({
                    success: false,
                    message: 'A selected subject is inactive or belongs to another school.'
                });
            }

            const subjectsById = new Map(
                validSubjects.recordset.map((item) => [
                    Number(item.SubjectMasterId),
                    item
                ])
            );

            let sectionIds = [null];

            if (group.scope === 'sections') {

                sectionIds = [];

                for (const rawMasterId of group.sectionMasterIds) {

                    const sectionMasterId = Number(rawMasterId);

                    const master = await transaction.request()
                        .input('SectionMasterId', sql.Int, sectionMasterId)
                        .input('SchoolId', sql.Int, schoolId)
                        .query(`
                            SELECT SectionMasterId, SectionName
                            FROM dbo.SectionMasters
                            WHERE SectionMasterId = @SectionMasterId
                              AND SchoolId = @SchoolId
                              AND IsActive = 1;
                        `);

                    if (!master.recordset.length) {
                        await transaction.rollback();

                        return res.status(400).json({
                            success: false,
                            message: 'A selected section is inactive or belongs to another school.'
                        });
                    }

                    const targetKey =
                        `${classId}:${streamId ?? 'none'}:${sectionMasterId}`;

                    if (sectionTargets.has(targetKey)) {
                        await transaction.rollback();

                        return res.status(400).json({
                            success: false,
                            message: 'A section has been selected in more than one assignment group for the same class and stream.'
                        });
                    }

                    sectionTargets.add(targetKey);

                    const sectionResult = await transaction.request()
                        .input('ClassId', sql.Int, classId)
                        .input('SchoolId', sql.Int, schoolId)
                        .input('StreamId', sql.Int, streamId)
                        .input('SectionMasterId', sql.Int, sectionMasterId)
                        .input('SectionName', sql.NVarChar(50), master.recordset[0].SectionName)
                        .query(`
                            IF EXISTS (
                                SELECT 1
                                FROM dbo.Sections WITH (UPDLOCK, HOLDLOCK)
                                WHERE SchoolId = @SchoolId
                                  AND ClassId = @ClassId
                                  AND SectionMasterId = @SectionMasterId
                                  AND (
                                      (StreamId = @StreamId)
                                      OR (StreamId IS NULL AND @StreamId IS NULL)
                                  )
                            )
                            BEGIN
                                UPDATE dbo.Sections
                                SET IsActive = 1,
                                    SectionName = @SectionName
                                WHERE SchoolId = @SchoolId
                                  AND ClassId = @ClassId
                                  AND SectionMasterId = @SectionMasterId
                                  AND (
                                      (StreamId = @StreamId)
                                      OR (StreamId IS NULL AND @StreamId IS NULL)
                                  );

                                SELECT TOP 1 SectionId
                                FROM dbo.Sections
                                WHERE SchoolId = @SchoolId
                                  AND ClassId = @ClassId
                                  AND SectionMasterId = @SectionMasterId
                                  AND (
                                      (StreamId = @StreamId)
                                      OR (StreamId IS NULL AND @StreamId IS NULL)
                                  );
                            END
                            ELSE
                            BEGIN
                                INSERT INTO dbo.Sections
                                    (SchoolId, ClassId, StreamId, SectionMasterId, SectionName)
                                OUTPUT INSERTED.SectionId
                                VALUES
                                    (@SchoolId, @ClassId, @StreamId, @SectionMasterId, @SectionName);
                            END
                        `);

                    sectionIds.push(sectionResult.recordset[0].SectionId);
                }
            }

            scopeTargets.push({
                classId,
                scope: group.scope,
                streamId,
                sectionIds,
                subjects: subjectMasterIds.map((id) => subjectsById.get(id))
            });
        }

        // Process each assignment scope

        for (const target of scopeTargets) {

            for (const sectionId of target.sectionIds) {

                const overlapRequest = transaction.request()
                    .input('ClassId', sql.Int, target.classId)
                    .input('SchoolId', sql.Int, schoolId)
                    .input('StreamId', sql.Int, target.streamId);

                const selectedParameters = target.subjects.map((subject, index) => {
                    overlapRequest.input(`OverlapSubject${index}`, sql.Int, subject.SubjectMasterId);
                    return `@OverlapSubject${index}`;
                });

                const conflictingScope = target.scope === 'class'
                    ? 'NOT (StreamId IS NULL AND SectionId IS NULL)'
                    : target.scope === 'stream'
                        ? '((StreamId IS NULL AND SectionId IS NULL) OR (StreamId = @StreamId AND SectionId IS NOT NULL))'
                        : '(StreamId IS NULL AND SectionId IS NULL OR (@StreamId IS NOT NULL AND StreamId = @StreamId AND SectionId IS NULL))';

                const overlaps = await overlapRequest.query(`
                    SELECT TOP 1 SubjectId
                    FROM dbo.Subjects
                    WHERE ClassId = @ClassId
                      AND SchoolId = @SchoolId
                      AND IsActive = 1
                      AND SubjectMasterId IN (${selectedParameters.join(', ')})
                      AND ${conflictingScope};
                `);

                if (overlaps.recordset.length) {
                    await transaction.rollback();

                    return res.status(409).json({
                        success: false,
                        message: 'A selected subject is already assigned at an overlapping class, stream, or section level. Remove the broader assignment first.'
                    });
                }

                const scopeRequest = transaction.request()
                    .input('ClassId', sql.Int, target.classId)
                    .input('SchoolId', sql.Int, schoolId)
                    .input('StreamId', sql.Int, target.streamId)
                    .input('SectionId', sql.Int, sectionId);

                const keepParameters = target.subjects.map((subject, index) => {
                    scopeRequest.input(`KeepSubject${index}`, sql.Int, subject.SubjectMasterId);
                    return `@KeepSubject${index}`;
                });

                const usedSubjectRequest = transaction.request()
                    .input('ClassId', sql.Int, target.classId)
                    .input('SchoolId', sql.Int, schoolId)
                    .input('StreamId', sql.Int, target.streamId)
                    .input('SectionId', sql.Int, sectionId);

                target.subjects.forEach((subject, index) => {
                    usedSubjectRequest.input(
                        `KeepSubject${index}`,
                        sql.Int,
                        subject.SubjectMasterId
                    );
                });

                const usedSubjects = await usedSubjectRequest.query(`
                    SELECT TOP 1 SU.SubjectId
                    FROM dbo.Subjects SU
                    WHERE SU.ClassId = @ClassId
                      AND SU.SchoolId = @SchoolId
                      AND (
                          (SU.StreamId = @StreamId)
                          OR (SU.StreamId IS NULL AND @StreamId IS NULL)
                      )
                      AND (
                          (SU.SectionId = @SectionId)
                          OR (SU.SectionId IS NULL AND @SectionId IS NULL)
                      )
                      AND SU.IsActive = 1
                      AND SU.SubjectMasterId NOT IN (${keepParameters.join(', ')})
                      AND (
                          EXISTS (
                              SELECT 1
                              FROM dbo.TeacherAssignments TA
                              WHERE TA.SubjectId = SU.SubjectId
                                AND TA.SchoolId = SU.SchoolId
                          )
                          OR EXISTS (
                              SELECT 1
                              FROM dbo.ExaminationSchedules ES
                              WHERE ES.SubjectId = SU.SubjectId
                                AND ES.SchoolId = SU.SchoolId
                          )
                      );
                `);

                if (usedSubjects.recordset.length) {
                    await transaction.rollback();

                    return res.status(409).json({
                        success: false,
                        message: 'A subject being removed is used by a teacher assignment or exam schedule. Reassign or resolve it before changing this scope.'
                    });
                }

                await scopeRequest.query(`
                    UPDATE dbo.Subjects
                    SET IsActive = 0
                    WHERE ClassId = @ClassId
                      AND SchoolId = @SchoolId
                      AND (
                          (StreamId = @StreamId)
                          OR (StreamId IS NULL AND @StreamId IS NULL)
                      )
                      AND (
                          (SectionId = @SectionId)
                          OR (SectionId IS NULL AND @SectionId IS NULL)
                      )
                      AND IsActive = 1
                      AND SubjectMasterId NOT IN (${keepParameters.join(', ')});
                `);

                for (const subject of target.subjects) {

                    await transaction.request()
                        .input('ClassId', sql.Int, target.classId)
                        .input('SchoolId', sql.Int, schoolId)
                        .input('StreamId', sql.Int, target.streamId)
                        .input('SectionId', sql.Int, sectionId)
                        .input('SubjectMasterId', sql.Int, subject.SubjectMasterId)
                        .input('SubjectName', sql.NVarChar(150), subject.SubjectName)
                        .input('SubjectCode', sql.NVarChar(50), subject.SubjectCode)
                        .input('MaximumMarks', sql.Int, subject.MaximumMarks)
                        .query(`
                            UPDATE dbo.Subjects
                            SET IsActive = 1,
                                SubjectName = @SubjectName,
                                SubjectCode = @SubjectCode,
                                MaximumMarks = @MaximumMarks
                            WHERE ClassId = @ClassId
                              AND SchoolId = @SchoolId
                              AND (
                                  (StreamId = @StreamId)
                                  OR (StreamId IS NULL AND @StreamId IS NULL)
                              )
                              AND (
                                  (SectionId = @SectionId)
                                  OR (SectionId IS NULL AND @SectionId IS NULL)
                              )
                              AND SubjectMasterId = @SubjectMasterId;

                            IF @@ROWCOUNT = 0
                                INSERT INTO dbo.Subjects (
                                    SchoolId,
                                    ClassId,
                                    StreamId,
                                    SectionId,
                                    SubjectMasterId,
                                    SubjectName,
                                    SubjectCode,
                                    MaximumMarks
                                )
                                VALUES (
                                    @SchoolId,
                                    @ClassId,
                                    @StreamId,
                                    @SectionId,
                                    @SubjectMasterId,
                                    @SubjectName,
                                    @SubjectCode,
                                    @MaximumMarks
                                );
                        `);
                }
            }
        }

        await transaction.commit();

        return res.status(200).json({
            success: true,
            message: 'Class assignments saved successfully.'
        });

    } catch (error) {

        if (transaction && !transaction._aborted) {
            try {
                await transaction.rollback();
            } catch (rollbackError) {
                console.error('Save Class Assignments Rollback Error:', rollbackError);
            }
        }

        console.error('Save Class Assignments Error:', error);

        return res.status(500).json({
            success: false,
            message: 'Unable to save class assignments.'
        });
    }
};


// ======================================================
// REMOVE CLASS ASSIGNMENT
// ======================================================

const removeAssignment = async (req, res) => {

    const schoolId = req.user.schoolId;
    const body = req.body || {};

    const classId = Number(body.classId);
    const streamId = nullableId(body.streamId);
    const sectionId = nullableId(body.sectionId);
    const scope = body.scope;

    if (!schoolId) {
        return res.status(403).json({
            success: false,
            message: 'School not assigned to this account.'
        });
    }

    if (
        !isPositiveId(classId) ||
        (streamId !== null && (!Number.isInteger(streamId) || streamId <= 0)) ||
        (sectionId !== null && (!Number.isInteger(sectionId) || sectionId <= 0))
    ) {
        return res.status(400).json({
            success: false,
            message: 'Choose a valid assignment to remove.'
        });
    }

    if (
        !['class', 'stream', 'sections'].includes(scope) ||
        (scope === 'class' && (streamId !== null || sectionId !== null)) ||
        (scope === 'stream' && (streamId === null || sectionId !== null)) ||
        (scope === 'sections' && sectionId === null)
    ) {
        return res.status(400).json({
            success: false,
            message: 'The assignment scope is invalid.'
        });
    }

    let transaction;

    try {

        transaction = new sql.Transaction(await poolPromise);

        await transaction.begin();

        const classResult = await transaction.request()
            .input('ClassId', sql.Int, classId)
            .input('SchoolId', sql.Int, schoolId)
            .query(`
                SELECT ClassId
                FROM dbo.Classes
                WHERE ClassId = @ClassId
                  AND SchoolId = @SchoolId
                  AND IsActive = 1;
            `);

        if (!classResult.recordset.length) {
            await transaction.rollback();

            return res.status(404).json({
                success: false,
                message: 'The assignment class was not found.'
            });
        }

        if (sectionId !== null) {

            const section = await transaction.request()
                .input('SectionId', sql.Int, sectionId)
                .input('ClassId', sql.Int, classId)
                .input('SchoolId', sql.Int, schoolId)
                .input('StreamId', sql.Int, streamId)
                .query(`
                    SELECT SectionId
                    FROM dbo.Sections
                    WHERE SectionId = @SectionId
                      AND ClassId = @ClassId
                      AND SchoolId = @SchoolId
                      AND (
                          (StreamId = @StreamId)
                          OR (StreamId IS NULL AND @StreamId IS NULL)
                      )
                      AND IsActive = 1;
                `);

            if (!section.recordset.length) {
                await transaction.rollback();

                return res.status(404).json({
                    success: false,
                    message: 'The assignment section is no longer active.'
                });
            }
        }

        const usedSubjects = await transaction.request()
            .input('ClassId', sql.Int, classId)
            .input('SchoolId', sql.Int, schoolId)
            .input('StreamId', sql.Int, streamId)
            .input('SectionId', sql.Int, sectionId)
            .query(`
                SELECT TOP 1 SU.SubjectId
                FROM dbo.Subjects SU
                WHERE SU.ClassId = @ClassId
                  AND SU.SchoolId = @SchoolId
                  AND (
                      (SU.StreamId = @StreamId)
                      OR (SU.StreamId IS NULL AND @StreamId IS NULL)
                  )
                  AND (
                      (SU.SectionId = @SectionId)
                      OR (SU.SectionId IS NULL AND @SectionId IS NULL)
                  )
                  AND SU.IsActive = 1
                  AND (
                      EXISTS (
                          SELECT 1
                          FROM dbo.TeacherAssignments TA
                          WHERE TA.SubjectId = SU.SubjectId
                            AND TA.SchoolId = SU.SchoolId
                      )
                      OR EXISTS (
                          SELECT 1
                          FROM dbo.ExaminationSchedules ES
                          WHERE ES.SubjectId = SU.SubjectId
                            AND ES.SchoolId = SU.SchoolId
                      )
                  );
            `);

        if (usedSubjects.recordset.length) {
            await transaction.rollback();

            return res.status(409).json({
                success: false,
                message: 'This assignment is used by a teacher assignment or exam schedule. Reassign or resolve it before removing the mapping.'
            });
        }

        const result = await transaction.request()
            .input('ClassId', sql.Int, classId)
            .input('SchoolId', sql.Int, schoolId)
            .input('StreamId', sql.Int, streamId)
            .input('SectionId', sql.Int, sectionId)
            .query(`
                UPDATE dbo.Subjects
                SET IsActive = 0
                WHERE ClassId = @ClassId
                  AND SchoolId = @SchoolId
                  AND (
                      (StreamId = @StreamId)
                      OR (StreamId IS NULL AND @StreamId IS NULL)
                  )
                  AND (
                      (SectionId = @SectionId)
                      OR (SectionId IS NULL AND @SectionId IS NULL)
                  )
                  AND IsActive = 1;

                SELECT @@ROWCOUNT AS AffectedRows;
            `);

        if (!result.recordset[0].AffectedRows) {
            await transaction.rollback();

            return res.status(404).json({
                success: false,
                message: 'No active subjects are assigned at this scope.'
            });
        }

        await transaction.commit();

        return res.status(200).json({
            success: true,
            message: 'Assignment removed. Academic records were preserved.'
        });

    } catch (error) {

        if (transaction && !transaction._aborted) {
            try {
                await transaction.rollback();
            } catch (rollbackError) {
                console.error('Remove Class Assignment Rollback Error:', rollbackError);
            }
        }

        console.error('Remove Class Assignment Error:', error);

        return res.status(500).json({
            success: false,
            message: 'Unable to remove class assignment.'
        });
    }
};


// ======================================================
// EXPORT
// ======================================================

module.exports = {
    getAssignments,
    saveAssignments,
    removeAssignment
};