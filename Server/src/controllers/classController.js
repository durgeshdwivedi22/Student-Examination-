
const { sql, poolPromise } = require('../config/db');

// CREATE CLASS
const createClass = async (req, res) => {
    try {
        const { className, displayOrder } = req.body;
        const schoolId = req.user.schoolId;

        const parsedDisplayOrder =
            displayOrder == null || displayOrder === ''
                ? null
                : Number(displayOrder);

        if (
            typeof className !== 'string' ||
            !className.trim() ||
            className.trim().length > 100
        ) {
            return res.status(400).json({
                success: false,
                message: 'Class name is required and must be 100 characters or fewer.'
            });
        }

        if (
            parsedDisplayOrder !== null &&
            (!Number.isInteger(parsedDisplayOrder) || parsedDisplayOrder < 0)
        ) {
            return res.status(400).json({
                success: false,
                message: 'Display order must be a non-negative whole number.'
            });
        }

        if (!schoolId) {
            return res.status(403).json({
                success: false,
                message: 'School not assigned to this account.'
            });
        }

        const pool = await poolPromise;

        // Check duplicate class
        const existingClass = await pool.request()
            .input('SchoolId', sql.Int, schoolId)
            .input('ClassName', sql.NVarChar(100), className.trim())
            .query(`
                SELECT ClassId
                FROM dbo.Classes
                WHERE SchoolId = @SchoolId
                  AND ClassName = @ClassName;
            `);

        if (existingClass.recordset.length > 0) {
            return res.status(409).json({
                success: false,
                message: 'Class already exists.'
            });
        }

        // Insert class
        const result = await pool.request()
            .input('SchoolId', sql.Int, schoolId)
            .input('ClassName', sql.NVarChar(100), className.trim())
            .input('DisplayOrder', sql.Int, parsedDisplayOrder)
            .query(`
                INSERT INTO dbo.Classes
                (
                    SchoolId,
                    ClassName,
                    DisplayOrder
                )
                OUTPUT INSERTED.*
                VALUES
                (
                    @SchoolId,
                    @ClassName,
                    @DisplayOrder
                );
            `);

        return res.status(201).json({
            success: true,
            message: 'Class created successfully.',
            class: result.recordset[0]
        });

    } catch (error) {
        console.error('Create Class Error:', error);

        if (error.number === 2601 || error.number === 2627) {
            return res.status(409).json({
                success: false,
                message: 'A class with this name already exists for 2026-27.'
            });
        }

        return res.status(500).json({
            success: false,
            message: error.message || 'Internal Server Error.'
        });
    }
};


// GET ALL CLASSES
const getClasses = async (req, res) => {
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
                SELECT C.*
                FROM dbo.Classes C
                WHERE C.SchoolId = @SchoolId
                ORDER BY C.DisplayOrder, C.ClassId;

                SELECT CS.ClassId, CS.StreamId
                FROM dbo.ClassStreams CS
                INNER JOIN dbo.Classes C
                    ON C.ClassId = CS.ClassId
                    AND C.SchoolId = CS.SchoolId
                WHERE CS.SchoolId = @SchoolId
                ORDER BY CS.ClassId, CS.StreamId;
            `);

        return res.status(200).json({
            success: true,
            classes: result.recordsets[0],
            classStreams: result.recordsets[1]
        });

    } catch (error) {
        console.error('Get Classes Error:', error);

        return res.status(500).json({
            success: false,
            message: error.message || 'Internal Server Error.'
        });
    }
};


// UPDATE CLASS
const updateClass = async (req, res) => {
    try {
        const classId = Number(req.params.classId);
        const schoolId = req.user.schoolId;

        const className =
            typeof req.body.className === 'string'
                ? req.body.className.trim()
                : '';

        const displayOrder =
            req.body.displayOrder == null || req.body.displayOrder === ''
                ? null
                : Number(req.body.displayOrder);

        if (!Number.isInteger(classId) || classId <= 0) {
            return res.status(400).json({
                success: false,
                message: 'Invalid class ID.'
            });
        }

        if (!schoolId) {
            return res.status(403).json({
                success: false,
                message: 'School not assigned to this account.'
            });
        }

        if (!className || className.length > 100) {
            return res.status(400).json({
                success: false,
                message: 'Class name is required and must be 100 characters or fewer.'
            });
        }

        if (
            displayOrder !== null &&
            (!Number.isInteger(displayOrder) || displayOrder < 0)
        ) {
            return res.status(400).json({
                success: false,
                message: 'Display order must be a non-negative whole number.'
            });
        }

        const pool = await poolPromise;

        const current = await pool.request()
            .input('ClassId', sql.Int, classId)
            .input('SchoolId', sql.Int, schoolId)
            .query(`SELECT ClassId FROM dbo.Classes WHERE ClassId = @ClassId AND SchoolId = @SchoolId;`);

        if (!current.recordset.length) {
            return res.status(404).json({
                success: false,
                message: 'Class not found in this school.'
            });
        }

        const duplicate = await pool.request()
            .input('ClassId', sql.Int, classId)
            .input('SchoolId', sql.Int, schoolId)
            .input('ClassName', sql.NVarChar(100), className)
            .query(`
                SELECT ClassId
                FROM dbo.Classes
                WHERE SchoolId = @SchoolId
                  AND ClassName = @ClassName
                  AND ClassId <> @ClassId;
            `);

        if (duplicate.recordset.length) {
            return res.status(409).json({
                success: false,
                message: 'A class with this name already exists.'
            });
        }

        const result = await pool.request()
            .input('ClassId', sql.Int, classId)
            .input('SchoolId', sql.Int, schoolId)
            .input('ClassName', sql.NVarChar(100), className)
            .input('DisplayOrder', sql.Int, displayOrder)
            .query(`
                UPDATE dbo.Classes
                SET
                    ClassName = @ClassName,
                    DisplayOrder = @DisplayOrder
                OUTPUT INSERTED.*
                WHERE ClassId = @ClassId
                  AND SchoolId = @SchoolId;
            `);

        return res.status(200).json({
            success: true,
            message: 'Class updated successfully.',
            class: result.recordset[0]
        });

    } catch (error) {
        console.error('Update Class Error:', error);

        if (error.number === 2601 || error.number === 2627) {
            return res.status(409).json({
                success: false,
                message: 'A class with this name already exists for 2026-27.'
            });
        }

        return res.status(500).json({
            success: false,
            message: error.message || 'Unable to update class.'
        });
    }
};


// DEACTIVATE CLASS
const deactivateClass = async (req, res) => {
    try {
        const classId = Number(req.params.classId);
        const schoolId = req.user.schoolId;

        if (!Number.isInteger(classId) || classId <= 0) {
            return res.status(400).json({
                success: false,
                message: 'Invalid class ID.'
            });
        }

        if (!schoolId) {
            return res.status(403).json({
                success: false,
                message: 'School not assigned to this account.'
            });
        }

        const pool = await poolPromise;

        const usage = await pool.request()
            .input('ClassId', sql.Int, classId)
            .input('SchoolId', sql.Int, schoolId)
            .query(`
                SELECT TOP 1 C.ClassId
                FROM dbo.Classes C
                WHERE C.ClassId = @ClassId
                  AND C.SchoolId = @SchoolId
                  AND (
                    EXISTS (
                        SELECT 1
                        FROM dbo.Students ST
                        WHERE ST.ClassId = C.ClassId
                          AND ST.SchoolId = C.SchoolId
                    )
                    OR EXISTS (
                        SELECT 1
                        FROM dbo.TeacherAssignments TA
                        WHERE TA.ClassId = C.ClassId
                          AND TA.SchoolId = C.SchoolId
                    )
                    OR EXISTS (
                        SELECT 1
                        FROM dbo.ExaminationSchedules ES
                        WHERE ES.ClassId = C.ClassId
                          AND ES.SchoolId = C.SchoolId
                    )
                  );
            `);

        if (usage.recordset.length) {
            return res.status(409).json({
                success: false,
                message: 'This class has students, teacher assignments, or exam schedules. Resolve those records before deactivating it.'
            });
        }

        const result = await pool.request()
            .input('ClassId', sql.Int, classId)
            .input('SchoolId', sql.Int, schoolId)
            .query(`
                UPDATE dbo.Classes
                SET IsActive = 0
                WHERE ClassId = @ClassId
                  AND SchoolId = @SchoolId;

                SELECT @@ROWCOUNT AS AffectedRows;
            `);

        if (!result.recordset[0].AffectedRows) {
            return res.status(404).json({
                success: false,
                message: 'Class not found in this school.'
            });
        }

        return res.status(200).json({
            success: true,
            message: 'Class removed successfully.'
        });

    } catch (error) {
        console.error('Deactivate Class Error:', error);

        return res.status(500).json({
            success: false,
            message: error.message || 'Unable to remove class.'
        });
    }
};


// ACTIVATE CLASS
const activateClass = async (req, res) => {
    try {
        const classId = Number(req.params.classId);
        const schoolId = req.user.schoolId;

        if (!Number.isInteger(classId) || classId <= 0) {
            return res.status(400).json({
                success: false,
                message: 'Invalid class ID.'
            });
        }

        if (!schoolId) {
            return res.status(403).json({
                success: false,
                message: 'School not assigned to this account.'
            });
        }

        const pool = await poolPromise;

        const result = await pool.request()
            .input('ClassId', sql.Int, classId)
            .input('SchoolId', sql.Int, schoolId)
            .query(`
                UPDATE dbo.Classes
                SET IsActive = 1
                WHERE ClassId = @ClassId
                  AND SchoolId = @SchoolId
                  AND IsActive = 0;

                SELECT @@ROWCOUNT AS AffectedRows;
            `);

        if (!result.recordset[0].AffectedRows) {
            return res.status(404).json({
                success: false,
                message: 'Inactive class not found in this school.'
            });
        }

        return res.status(200).json({
            success: true,
            message: 'Class reactivated successfully.'
        });

    } catch (error) {
        console.error('Activate Class Error:', error);

        return res.status(500).json({
            success: false,
            message: error.message || 'Unable to reactivate class.'
        });
    }
};


const deleteClass = async (req, res) => {
    let transaction;
    try {
        const classId = Number(req.params.classId);
        const schoolId = req.user.schoolId;
        if (!Number.isInteger(classId) || classId <= 0) {
            return res.status(400).json({ success:false, message:'Invalid class ID.' });
        }

        const pool = await poolPromise;
        transaction = new sql.Transaction(pool);
        await transaction.begin();

        const current = await new sql.Request(transaction)
            .input('SchoolId', sql.Int, schoolId)
            .input('ClassId', sql.Int, classId)
            .query(`SELECT ClassId FROM dbo.Classes WHERE SchoolId=@SchoolId AND ClassId=@ClassId`);
        if (!current.recordset.length) {
            await transaction.rollback();
            return res.status(404).json({ success:false, message:'Class not found.' });
        }

        const usage = await new sql.Request(transaction)
            .input('SchoolId', sql.Int, schoolId)
            .input('ClassId', sql.Int, classId)
            .query(`
                SELECT 1 AS Used FROM dbo.Students WHERE SchoolId=@SchoolId AND ClassId=@ClassId
                UNION ALL SELECT 1 FROM dbo.TeacherAssignments WHERE SchoolId=@SchoolId AND ClassId=@ClassId
                UNION ALL SELECT 1 FROM dbo.Examinations WHERE SchoolId=@SchoolId AND ClassId=@ClassId
                UNION ALL SELECT 1 FROM dbo.ExaminationSchedules WHERE SchoolId=@SchoolId AND ClassId=@ClassId
            `);
        if (usage.recordset.length) {
            await transaction.rollback();
            return res.status(409).json({
                success:false,
                message:'This class is used by students, examinations, assignments, or schedules and cannot be deleted.'
            });
        }

        await new sql.Request(transaction)
            .input('SchoolId', sql.Int, schoolId).input('ClassId', sql.Int, classId)
            .query(`DELETE FROM dbo.Sections WHERE SchoolId=@SchoolId AND ClassId=@ClassId`);
        await new sql.Request(transaction)
            .input('SchoolId', sql.Int, schoolId).input('ClassId', sql.Int, classId)
            .query(`DELETE FROM dbo.Subjects WHERE SchoolId=@SchoolId AND ClassId=@ClassId`);
        await new sql.Request(transaction)
            .input('SchoolId', sql.Int, schoolId).input('ClassId', sql.Int, classId)
            .query(`DELETE FROM dbo.ClassStreams WHERE SchoolId=@SchoolId AND ClassId=@ClassId`);
        await new sql.Request(transaction)
            .input('SchoolId', sql.Int, schoolId).input('ClassId', sql.Int, classId)
            .query(`DELETE FROM dbo.Classes WHERE SchoolId=@SchoolId AND ClassId=@ClassId`);

        await transaction.commit();
        return res.status(200).json({ success:true, message:'Class deleted successfully.' });
    } catch (error) {
        if (transaction) {
            try { await transaction.rollback(); } catch (_) {}
        }
        console.error('Delete Class Error:', error);
        return res.status(500).json({ success:false, message:error.number === 547
            ? 'This class is linked to existing records and cannot be deleted.'
            : 'Unable to delete class.' });
    }
};


const saveClassConfiguration = async (req, res) => {
   let transaction;
   try {
       const schoolId = req.user.schoolId;
       const classIdParam = Number(req.params.classId);
       const className = typeof req.body.className === 'string' ? req.body.className.trim() : '';
       const streamIds = Array.isArray(req.body.streamIds)
           ? [...new Set(req.body.streamIds.map(Number).filter((id) => Number.isInteger(id) && id > 0))]
           : [];
       const subjects = Array.isArray(req.body.subjects) ? req.body.subjects : [];

       if (!schoolId) return res.status(403).json({ success:false, message:'School not assigned to this account.' });
       if (!className || className.length > 100) return res.status(400).json({ success:false, message:'Enter a valid class name.' });
       if (!streamIds.length) return res.status(400).json({ success:false, message:'Select at least one stream.' });
       if (!subjects.length) return res.status(400).json({ success:false, message:'Select at least one subject.' });

       const normalizedSubjects = subjects.map((item) => ({
           streamId: Number(item.streamId),
           subjectName: typeof item.subjectName === 'string' ? item.subjectName.trim() : '',
           maximumMarks: Number(item.maximumMarks)
       })).filter((item) => item.subjectName);

       if (normalizedSubjects.length !== subjects.length ||
           normalizedSubjects.some((item) => !streamIds.includes(item.streamId) ||
               !Number.isInteger(item.maximumMarks) || item.maximumMarks < 1 || item.maximumMarks > 10000)) {
           return res.status(400).json({ success:false, message:'Every subject must have a valid stream and maximum marks.' });
       }

       const pool = await poolPromise;
       transaction = new sql.Transaction(pool);
       await transaction.begin();

       const validStreams = await new sql.Request(transaction)
           .input('SchoolId', sql.Int, schoolId)
           .query(`SELECT StreamId FROM dbo.Streams WHERE SchoolId=@SchoolId AND IsActive=1`);
       const validStreamIds = validStreams.recordset.map((row) => row.StreamId);
       if (streamIds.some((streamId) => !validStreamIds.includes(streamId))) {
           await transaction.rollback();
           return res.status(400).json({ success:false, message:'One or more streams are invalid or inactive.' });
       }

       let classId = Number.isInteger(classIdParam) && classIdParam > 0 ? classIdParam : null;
       if (classId) {
           const existingClass = await new sql.Request(transaction)
               .input('SchoolId', sql.Int, schoolId)
               .input('ClassId', sql.Int, classId)
               .query(`SELECT ClassId FROM dbo.Classes WHERE SchoolId=@SchoolId AND ClassId=@ClassId`);
           if (!existingClass.recordset.length) {
               await transaction.rollback();
               return res.status(404).json({ success:false, message:'Class not found.' });
           }
           const duplicate = await new sql.Request(transaction)
               .input('SchoolId', sql.Int, schoolId)
               .input('ClassId', sql.Int, classId)
               .input('ClassName', sql.NVarChar(100), className)
               .query(`SELECT ClassId FROM dbo.Classes WHERE SchoolId=@SchoolId AND ClassName=@ClassName AND ClassId<>@ClassId`);
           if (duplicate.recordset.length) {
               await transaction.rollback();
               return res.status(409).json({ success:false, message:'A class with this name already exists.' });
           }
           await new sql.Request(transaction)
               .input('SchoolId', sql.Int, schoolId).input('ClassId', sql.Int, classId)
               .input('ClassName', sql.NVarChar(100), className)
               .query(`UPDATE dbo.Classes SET ClassName=@ClassName WHERE SchoolId=@SchoolId AND ClassId=@ClassId`);
       } else {
           const result = await new sql.Request(transaction)
               .input('SchoolId', sql.Int, schoolId)
               .input('ClassName', sql.NVarChar(100), className)
               .query(`INSERT INTO dbo.Classes (SchoolId,ClassName) OUTPUT INSERTED.ClassId VALUES (@SchoolId,@ClassName)`);
           classId = result.recordset[0].ClassId;
       }

       for (const streamId of streamIds) {
           await new sql.Request(transaction)
               .input('SchoolId', sql.Int, schoolId).input('ClassId', sql.Int, classId).input('StreamId', sql.Int, streamId)
               .query(`IF NOT EXISTS (
                           SELECT 1 FROM dbo.ClassStreams
                           WHERE SchoolId=@SchoolId AND ClassId=@ClassId AND StreamId=@StreamId
                       )
                       INSERT INTO dbo.ClassStreams (SchoolId,ClassId,StreamId)
                       VALUES (@SchoolId,@ClassId,@StreamId)`);
       }

       await new sql.Request(transaction)
           .input('SchoolId', sql.Int, schoolId).input('ClassId', sql.Int, classId)
           .query(`UPDATE dbo.Subjects SET IsActive=0 WHERE SchoolId=@SchoolId AND ClassId=@ClassId`);

       for (const item of normalizedSubjects) {
           let masterResult = await new sql.Request(transaction)
               .input('SchoolId', sql.Int, schoolId)
               .input('SubjectName', sql.NVarChar(150), item.subjectName)
               .query(`SELECT SubjectMasterId FROM dbo.SubjectMasters WHERE SchoolId=@SchoolId AND SubjectName=@SubjectName`);
           let masterId = masterResult.recordset[0]?.SubjectMasterId;
           if (!masterId) {
               masterResult = await new sql.Request(transaction)
                   .input('SchoolId', sql.Int, schoolId)
                   .input('SubjectName', sql.NVarChar(150), item.subjectName)
                   .input('MaximumMarks', sql.Int, item.maximumMarks)
                   .query(`INSERT INTO dbo.SubjectMasters (SchoolId,SubjectName,MaximumMarks) OUTPUT INSERTED.SubjectMasterId VALUES (@SchoolId,@SubjectName,@MaximumMarks)`);
               masterId = masterResult.recordset[0].SubjectMasterId;
           } else {
               await new sql.Request(transaction)
                   .input('SchoolId', sql.Int, schoolId)
                   .input('SubjectMasterId', sql.Int, masterId)
                   .input('MaximumMarks', sql.Int, item.maximumMarks)
                   .query(`UPDATE dbo.SubjectMasters SET MaximumMarks=@MaximumMarks,IsActive=1
                           WHERE SchoolId=@SchoolId AND SubjectMasterId=@SubjectMasterId`);
           }

           await new sql.Request(transaction)
               .input('SchoolId', sql.Int, schoolId).input('ClassId', sql.Int, classId)
               .input('StreamId', sql.Int, item.streamId).input('SubjectMasterId', sql.Int, masterId)
               .input('SubjectName', sql.NVarChar(150), item.subjectName)
               .input('MaximumMarks', sql.Int, item.maximumMarks)
               .query(`
                   UPDATE dbo.Subjects
                   SET SubjectName=@SubjectName,SubjectMasterId=@SubjectMasterId,MaximumMarks=@MaximumMarks,IsActive=1
                   WHERE SchoolId=@SchoolId AND ClassId=@ClassId AND StreamId=@StreamId
                     AND LOWER(LTRIM(RTRIM(SubjectName)))=LOWER(LTRIM(RTRIM(@SubjectName)));
                   IF @@ROWCOUNT=0
                       INSERT INTO dbo.Subjects
                           (SchoolId,ClassId,StreamId,SubjectMasterId,SubjectName,MaximumMarks,IsActive)
                       VALUES
                           (@SchoolId,@ClassId,@StreamId,@SubjectMasterId,@SubjectName,@MaximumMarks,1);
               `);
       }

       await transaction.commit();
       return res.status(classIdParam ? 200 : 201).json({
           success:true,
           message:classIdParam ? 'Class updated successfully.' : 'Class created successfully.',
           classId
       });
   } catch (error) {
       if (transaction) {
           try { await transaction.rollback(); } catch (_) {}
       }
       console.error('Save Class Configuration Error:', error);
       if (error.number === 2601 || error.number === 2627) return res.status(409).json({ success:false,message:'This class or relationship already exists.' });
       if (error.number === 547) return res.status(409).json({ success:false,message:'This stream cannot be removed because it is used by existing sections or students.' });
       return res.status(500).json({ success:false,message:'Unable to save class configuration.' });
   }
};

module.exports = {
    createClass,
    getClasses,
    updateClass,
    deactivateClass,
    activateClass,
    deleteClass,
    saveClassConfiguration
};
