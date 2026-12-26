const { sql, poolPromise } = require('../config/db');

const getMasters = async (req, res, kind) => {
    try {
        const schoolId = req.user.schoolId;
        if (!schoolId) return res.status(403).json({ success: false, message: 'School not assigned to this account.' });
        const table = kind === 'section' ? 'SectionMasters' : 'SubjectMasters';
        const columns = kind === 'section'
            ? 'SectionMasterId, SectionName, IsActive, CreatedAt'
            : 'SubjectMasterId, SubjectName, SubjectCode, MaximumMarks, IsActive, CreatedAt';
        const result = await (await poolPromise).request()
            .input('SchoolId', sql.Int, schoolId)
            .query(`SELECT ${columns} FROM dbo.${table} WHERE SchoolId = @SchoolId ORDER BY ${kind === 'section' ? 'SectionName' : 'SubjectName'};`);
        return res.status(200).json({ success: true, [kind === 'section' ? 'sectionMasters' : 'subjectMasters']: result.recordset });
    } catch (error) {
        console.error(`Get ${kind} Masters Error:`, error);
        return res.status(500).json({ success: false, message: `Unable to load ${kind} masters.` });
    }
};

const createMaster = async (req, res, kind) => {
    try {
        const schoolId = req.user.schoolId;
        const name = typeof req.body[kind === 'section' ? 'sectionName' : 'subjectName'] === 'string'
            ? req.body[kind === 'section' ? 'sectionName' : 'subjectName'].trim()
            : '';
        if (!schoolId) return res.status(403).json({ success: false, message: 'School not assigned to this account.' });
        if (!name) return res.status(400).json({ success: false, message: `${kind === 'section' ? 'Section' : 'Subject'} name is required.` });
        const subjectCode = typeof req.body.subjectCode === 'string' ? req.body.subjectCode.trim() || null : null;
        const maximumMarks = Number(req.body.maximumMarks || 100);
        if (kind === 'subject') {
            if (!Number.isInteger(maximumMarks) || maximumMarks <= 0 || maximumMarks > 10000) {
                return res.status(400).json({ success: false, message: 'Maximum marks must be between 1 and 10000.' });
            }
        }

        const result = kind === 'section'
            ? await (await poolPromise).request()
                .input('SchoolId', sql.Int, schoolId)
                .input('Name', sql.NVarChar(50), name)
                .query(`INSERT INTO dbo.SectionMasters (SchoolId, SectionName) OUTPUT INSERTED.* VALUES (@SchoolId, @Name);`)
            : await (await poolPromise).request()
                .input('SchoolId', sql.Int, schoolId)
                .input('Name', sql.NVarChar(150), name)
                .input('Code', sql.NVarChar(50), subjectCode)
                .input('MaximumMarks', sql.Int, maximumMarks)
                .query(`
                    INSERT INTO dbo.SubjectMasters (SchoolId, SubjectName, SubjectCode, MaximumMarks)
                    OUTPUT INSERTED.*
                    VALUES (@SchoolId, @Name, @Code, @MaximumMarks);
                `);
        return res.status(201).json({ success: true, message: `${kind === 'section' ? 'Section' : 'Subject'} master created.`, master: result.recordset[0] });
    } catch (error) {
        console.error(`Create ${kind} Master Error:`, error);
        if (error.number === 2601 || error.number === 2627) {
            return res.status(409).json({ success: false, message: `That ${kind} already exists in this school.` });
        }
        return res.status(500).json({ success: false, message: `Unable to create ${kind} master.` });
    }
};

const updateMaster = async (req, res, kind) => {
    let transaction;
    try {
        const masterId = Number(req.params.masterId);
        const schoolId = req.user.schoolId;
        const name = typeof req.body[kind === 'section' ? 'sectionName' : 'subjectName'] === 'string'
            ? req.body[kind === 'section' ? 'sectionName' : 'subjectName'].trim()
            : '';
        const idColumn = kind === 'section' ? 'SectionMasterId' : 'SubjectMasterId';
        const table = kind === 'section' ? 'SectionMasters' : 'SubjectMasters';
        const nameColumn = kind === 'section' ? 'SectionName' : 'SubjectName';
        const mappedTable = kind === 'section' ? 'Sections' : 'Subjects';
        const mappedName = kind === 'section' ? 'SectionName' : 'SubjectName';
        if (!Number.isInteger(masterId) || masterId <= 0) return res.status(400).json({ success: false, message: 'Invalid master ID.' });
        if (!schoolId) return res.status(403).json({ success: false, message: 'School not assigned to this account.' });
        if (!name) return res.status(400).json({ success: false, message: `${kind === 'section' ? 'Section' : 'Subject'} name is required.` });
        const pool = await poolPromise;
        transaction = new sql.Transaction(pool);
        await transaction.begin();
        const request = transaction.request()
            .input('MasterId', sql.Int, masterId)
            .input('SchoolId', sql.Int, schoolId)
            .input('Name', kind === 'section' ? sql.NVarChar(50) : sql.NVarChar(150), name);
        if (kind === 'section') {
            await request.query(`
                UPDATE dbo.${table} SET ${nameColumn} = @Name
                WHERE ${idColumn} = @MasterId AND SchoolId = @SchoolId;
            `);
            await transaction.request()
                .input('MasterId', sql.Int, masterId)
                .input('SchoolId', sql.Int, schoolId)
                .input('Name', sql.NVarChar(50), name)
                .query(`UPDATE dbo.${mappedTable} SET ${mappedName} = @Name WHERE SchoolId = @SchoolId AND ${idColumn} = @MasterId;`);
        } else {
            const subjectCode = typeof req.body.subjectCode === 'string' ? req.body.subjectCode.trim() || null : null;
            const maximumMarks = Number(req.body.maximumMarks);
            if (!Number.isInteger(maximumMarks) || maximumMarks <= 0 || maximumMarks > 10000) {
                await transaction.rollback();
                return res.status(400).json({ success: false, message: 'Maximum marks must be between 1 and 10000.' });
            }
            await request
                .input('Code', sql.NVarChar(50), subjectCode)
                .input('MaximumMarks', sql.Int, maximumMarks)
                .query(`
                    UPDATE dbo.${table} SET ${nameColumn} = @Name, SubjectCode = @Code, MaximumMarks = @MaximumMarks
                    WHERE ${idColumn} = @MasterId AND SchoolId = @SchoolId;
                `);
            await transaction.request()
                .input('MasterId', sql.Int, masterId)
                .input('SchoolId', sql.Int, schoolId)
                .input('Name', sql.NVarChar(150), name)
                .input('Code', sql.NVarChar(50), subjectCode)
                .input('MaximumMarks', sql.Int, maximumMarks)
                .query(`
                    UPDATE dbo.${mappedTable}
                    SET ${mappedName} = @Name, SubjectCode = @Code, MaximumMarks = @MaximumMarks
                    WHERE SchoolId = @SchoolId AND ${idColumn} = @MasterId;
                `);
        }
        const found = await transaction.request()
            .input('MasterId', sql.Int, masterId)
            .input('SchoolId', sql.Int, schoolId)
            .query(`SELECT ${idColumn} FROM dbo.${table} WHERE ${idColumn} = @MasterId AND SchoolId = @SchoolId;`);
        if (!found.recordset.length) {
            await transaction.rollback();
            return res.status(404).json({ success: false, message: `${kind} master not found.` });
        }
        await transaction.commit();
        return res.status(200).json({ success: true, message: `${kind === 'section' ? 'Section' : 'Subject'} master updated.` });
    } catch (error) {
        if (transaction && !transaction._aborted) {
            try { await transaction.rollback(); } catch (rollbackError) { console.error('Master update rollback error:', rollbackError); }
        }
        console.error(`Update ${kind} Master Error:`, error);
        if (error.number === 2601 || error.number === 2627) {
            return res.status(409).json({ success: false, message: `That ${kind} already exists in this school.` });
        }
        return res.status(500).json({ success: false, message: `Unable to update ${kind} master.` });
    }
};

const setMasterActive = async (req, res, kind, active) => {
    let transaction;
    try {
        const masterId = Number(req.params.masterId);
        const schoolId = req.user.schoolId;
        const table = kind === 'section' ? 'SectionMasters' : 'SubjectMasters';
        const idColumn = kind === 'section' ? 'SectionMasterId' : 'SubjectMasterId';
        const mappedTable = kind === 'section' ? 'Sections' : 'Subjects';
        if (!Number.isInteger(masterId) || masterId <= 0) return res.status(400).json({ success: false, message: 'Invalid master ID.' });
        if (!schoolId) return res.status(403).json({ success: false, message: 'School not assigned to this account.' });
        const pool = await poolPromise;
        transaction = new sql.Transaction(pool);
        await transaction.begin();
        if (!active) {
            const usage = kind === 'section'
                ? await transaction.request()
                    .input('MasterId', sql.Int, masterId)
                    .input('SchoolId', sql.Int, schoolId)
                    .query(`
                        SELECT TOP 1 S.SectionId
                        FROM dbo.Sections S
                        WHERE S.SectionMasterId = @MasterId AND S.SchoolId = @SchoolId
                          AND (
                            EXISTS (SELECT 1 FROM dbo.Students ST WHERE ST.SectionId = S.SectionId AND ST.SchoolId = S.SchoolId)
                            OR EXISTS (SELECT 1 FROM dbo.TeacherAssignments TA WHERE TA.SectionId = S.SectionId AND TA.SchoolId = S.SchoolId)
                            OR EXISTS (SELECT 1 FROM dbo.ExaminationSchedules ES WHERE ES.SectionId = S.SectionId AND ES.SchoolId = S.SchoolId)
                          );
                    `)
                : await transaction.request()
                    .input('MasterId', sql.Int, masterId)
                    .input('SchoolId', sql.Int, schoolId)
                    .query(`
                        SELECT TOP 1 SU.SubjectId
                        FROM dbo.Subjects SU
                        WHERE SU.SubjectMasterId = @MasterId AND SU.SchoolId = @SchoolId
                          AND (
                            EXISTS (SELECT 1 FROM dbo.TeacherAssignments TA WHERE TA.SubjectId = SU.SubjectId AND TA.SchoolId = SU.SchoolId)
                            OR EXISTS (SELECT 1 FROM dbo.ExaminationSchedules ES WHERE ES.SubjectId = SU.SubjectId AND ES.SchoolId = SU.SchoolId)
                          );
                    `);
            if (usage.recordset.length) {
                await transaction.rollback();
                return res.status(409).json({
                    success: false,
                    message: `This ${kind} is used by existing student, teacher, or exam records. Resolve those records before deactivating it.`
                });
            }
        }
        const result = await transaction.request()
            .input('MasterId', sql.Int, masterId)
            .input('SchoolId', sql.Int, schoolId)
            .input('Active', sql.Bit, active)
            .query(`
                UPDATE dbo.${table} SET IsActive = @Active
                WHERE ${idColumn} = @MasterId AND SchoolId = @SchoolId AND IsActive <> @Active;
                SELECT @@ROWCOUNT AS AffectedRows;
            `);
        if (!result.recordset[0].AffectedRows) {
            await transaction.rollback();
            return res.status(404).json({ success: false, message: `${kind} master not found or already has this status.` });
        }
        if (!active) {
            await transaction.request()
                .input('MasterId', sql.Int, masterId)
                .input('SchoolId', sql.Int, schoolId)
                .query(`UPDATE dbo.${mappedTable} SET IsActive = 0 WHERE ${idColumn} = @MasterId AND SchoolId = @SchoolId;`);
        }
        await transaction.commit();
        return res.status(200).json({
            success: true,
            message: active ? `${kind} master reactivated. Map it to classes to use it.` : `${kind} master deactivated; existing school records are preserved.`
        });
    } catch (error) {
        if (transaction && !transaction._aborted) {
            try { await transaction.rollback(); } catch (rollbackError) { console.error('Master status rollback error:', rollbackError); }
        }
        console.error(`Set ${kind} Master Status Error:`, error);
        return res.status(500).json({ success: false, message: `Unable to update ${kind} master status.` });
    }
};

const updateSectionMasterFromMapping = async (req, res) => {
    try {
        if (!req.user.schoolId) return res.status(403).json({ success: false, message: 'School not assigned to this account.' });
        const result = await (await poolPromise).request()
            .input('SectionId', sql.Int, Number(req.params.sectionId))
            .input('SchoolId', sql.Int, req.user.schoolId)
            .query('SELECT SectionMasterId FROM dbo.Sections WHERE SectionId = @SectionId AND SchoolId = @SchoolId;');
        if (!result.recordset.length) return res.status(404).json({ success: false, message: 'Section not found in your school.' });
        req.params.masterId = result.recordset[0].SectionMasterId;
        return updateMaster(req, res, 'section');
    } catch (error) {
        console.error('Update Section Master Mapping Error:', error);
        return res.status(500).json({ success: false, message: 'Unable to update section master.' });
    }
};

const updateSubjectMasterFromMapping = async (req, res) => {
    try {
        if (!req.user.schoolId) return res.status(403).json({ success: false, message: 'School not assigned to this account.' });
        const result = await (await poolPromise).request()
            .input('SubjectId', sql.Int, Number(req.params.subjectId))
            .input('SchoolId', sql.Int, req.user.schoolId)
            .query('SELECT SubjectMasterId FROM dbo.Subjects WHERE SubjectId = @SubjectId AND SchoolId = @SchoolId;');
        if (!result.recordset.length) return res.status(404).json({ success: false, message: 'Subject not found in your school.' });
        req.params.masterId = result.recordset[0].SubjectMasterId;
        return updateMaster(req, res, 'subject');
    } catch (error) {
        console.error('Update Subject Master Mapping Error:', error);
        return res.status(500).json({ success: false, message: 'Unable to update subject master.' });
    }
};

module.exports = {
    getSectionMasters: (req, res) => getMasters(req, res, 'section'),
    createSectionMaster: (req, res) => createMaster(req, res, 'section'),
    updateSectionMaster: (req, res) => updateMaster(req, res, 'section'),
    updateSectionMasterFromMapping,
    deactivateSectionMaster: (req, res) => setMasterActive(req, res, 'section', false),
    activateSectionMaster: (req, res) => setMasterActive(req, res, 'section', true),
    getSubjectMasters: (req, res) => getMasters(req, res, 'subject'),
    createSubjectMaster: (req, res) => createMaster(req, res, 'subject'),
    updateSubjectMaster: (req, res) => updateMaster(req, res, 'subject'),
    updateSubjectMasterFromMapping,
    deactivateSubjectMaster: (req, res) => setMasterActive(req, res, 'subject', false),
    activateSubjectMaster: (req, res) => setMasterActive(req, res, 'subject', true)
};
