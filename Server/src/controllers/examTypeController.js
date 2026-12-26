const { sql, poolPromise } = require('../config/db');

const getExamTypes = async (req, res) => {
    try {
        const schoolId = req.user.schoolId;
        if (!schoolId) return res.status(403).json({ success: false, message: 'School not assigned to this account.' });
        const result = await (await poolPromise).request()
            .input('SchoolId', sql.Int, schoolId)
            .query(`
                SELECT ExamTypeId, ExamTypeName, IsActive, CreatedAt
                FROM dbo.ExamTypes
                WHERE SchoolId = @SchoolId
                ORDER BY ExamTypeName;
            `);
        return res.status(200).json({ success: true, examTypes: result.recordset });
    } catch (error) {
        console.error('Get Exam Types Error:', error);
        return res.status(500).json({ success: false, message: 'Unable to load examination types.' });
    }
};

const createExamType = async (req, res) => {
    try {
        const schoolId = req.user.schoolId;
        const examTypeName = typeof req.body.examTypeName === 'string' ? req.body.examTypeName.trim() : '';
        if (!schoolId) return res.status(403).json({ success: false, message: 'School not assigned to this account.' });
        if (!examTypeName) return res.status(400).json({ success: false, message: 'Examination type name is required.' });

        const result = await (await poolPromise).request()
            .input('SchoolId', sql.Int, schoolId)
            .input('ExamTypeName', sql.NVarChar(100), examTypeName)
            .query(`
                INSERT INTO dbo.ExamTypes (SchoolId, ExamTypeName)
                OUTPUT INSERTED.*
                VALUES (@SchoolId, @ExamTypeName);
            `);
        return res.status(201).json({ success: true, message: 'Examination type created successfully.', examType: result.recordset[0] });
    } catch (error) {
        console.error('Create Exam Type Error:', error);
        if (error.number === 2601 || error.number === 2627) {
            return res.status(409).json({ success: false, message: 'This examination type already exists in your school.' });
        }
        return res.status(500).json({ success: false, message: 'Unable to create examination type.' });
    }
};

const updateExamType = async (req, res) => {
    let transaction;
    try {
        const examTypeId = Number(req.params.examTypeId);
        const schoolId = req.user.schoolId;
        const examTypeName = typeof req.body.examTypeName === 'string' ? req.body.examTypeName.trim() : '';
        if (!Number.isInteger(examTypeId) || examTypeId <= 0) return res.status(400).json({ success: false, message: 'Invalid examination type ID.' });
        if (!schoolId) return res.status(403).json({ success: false, message: 'School not assigned to this account.' });
        if (!examTypeName) return res.status(400).json({ success: false, message: 'Examination type name is required.' });

        const pool = await poolPromise;
        transaction = new sql.Transaction(pool);
        await transaction.begin();
        const updated = await transaction.request()
            .input('ExamTypeId', sql.Int, examTypeId)
            .input('SchoolId', sql.Int, schoolId)
            .input('ExamTypeName', sql.NVarChar(100), examTypeName)
            .query(`
                UPDATE dbo.ExamTypes
                SET ExamTypeName = @ExamTypeName
                WHERE ExamTypeId = @ExamTypeId AND SchoolId = @SchoolId;
                SELECT @@ROWCOUNT AS AffectedRows;
            `);
        if (!updated.recordset[0].AffectedRows) {
            await transaction.rollback();
            return res.status(404).json({ success: false, message: 'Examination type not found in your school.' });
        }
        await transaction.request()
            .input('ExamTypeId', sql.Int, examTypeId)
            .input('SchoolId', sql.Int, schoolId)
            .input('ExamTypeName', sql.NVarChar(100), examTypeName)
            .query(`
                UPDATE dbo.Examinations
                SET ExamType = @ExamTypeName
                WHERE ExamTypeId = @ExamTypeId AND SchoolId = @SchoolId;
            `);
        await transaction.commit();
        return res.status(200).json({ success: true, message: 'Examination type updated successfully.' });
    } catch (error) {
        if (transaction && !transaction._aborted) {
            try { await transaction.rollback(); } catch (rollbackError) {
                console.error('Update Exam Type Rollback Error:', rollbackError);
            }
        }
        console.error('Update Exam Type Error:', error);
        if (error.number === 2601 || error.number === 2627) {
            return res.status(409).json({ success: false, message: 'This examination type already exists in your school.' });
        }
        return res.status(500).json({ success: false, message: 'Unable to update examination type.' });
    }
};

const setExamTypeActive = async (req, res, active) => {
    try {
        const examTypeId = Number(req.params.examTypeId);
        const schoolId = req.user.schoolId;
        if (!Number.isInteger(examTypeId) || examTypeId <= 0) return res.status(400).json({ success: false, message: 'Invalid examination type ID.' });
        if (!schoolId) return res.status(403).json({ success: false, message: 'School not assigned to this account.' });

        const result = await (await poolPromise).request()
            .input('ExamTypeId', sql.Int, examTypeId)
            .input('SchoolId', sql.Int, schoolId)
            .input('IsActive', sql.Bit, active)
            .query(`
                UPDATE dbo.ExamTypes
                SET IsActive = @IsActive
                WHERE ExamTypeId = @ExamTypeId AND SchoolId = @SchoolId AND IsActive <> @IsActive;
                SELECT @@ROWCOUNT AS AffectedRows;
            `);
        if (!result.recordset[0].AffectedRows) {
            return res.status(404).json({ success: false, message: `${active ? 'Inactive' : 'Active'} examination type not found in your school.` });
        }
        return res.status(200).json({
            success: true,
            message: active ? 'Examination type reactivated successfully.' : 'Examination type deactivated; existing examinations are preserved.'
        });
    } catch (error) {
        console.error(`${active ? 'Activate' : 'Deactivate'} Exam Type Error:`, error);
        return res.status(500).json({ success: false, message: `Unable to ${active ? 'reactivate' : 'deactivate'} examination type.` });
    }
};

const deactivateExamType = (req, res) => setExamTypeActive(req, res, false);
const activateExamType = (req, res) => setExamTypeActive(req, res, true);

module.exports = {
    getExamTypes,
    createExamType,
    updateExamType,
    deactivateExamType,
    activateExamType
};
