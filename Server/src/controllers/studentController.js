const { sql, poolPromise } = require('../config/db');

const findCompatibleSection = async (pool, schoolId, classId, streamId) => {
    const result = await pool.request()
        .input('SchoolId', sql.Int, schoolId)
        .input('ClassId', sql.Int, classId)
        .input('StreamId', sql.Int, streamId)
        .query(`
            SELECT TOP 1 S.SectionId
            FROM dbo.Sections S
            WHERE S.SchoolId=@SchoolId AND S.ClassId=@ClassId AND S.IsActive=1
              AND (
                  (@StreamId IS NULL AND S.StreamId IS NULL)
                  OR S.StreamId=@StreamId
              )
            ORDER BY S.SectionId
        `);
    if (result.recordset[0]?.SectionId) return result.recordset[0].SectionId;

    const master = await pool.request()
        .input('SchoolId', sql.Int, schoolId)
        .input('SectionName', sql.NVarChar(50), 'A')
        .query(`
        IF NOT EXISTS (
            SELECT 1 FROM dbo.SectionMasters
            WHERE SchoolId=@SchoolId AND SectionName='A'
        )
            INSERT INTO dbo.SectionMasters (SchoolId,SectionName)
            VALUES (@SchoolId,'A');
        SELECT SectionMasterId
        FROM dbo.SectionMasters
        WHERE SchoolId=@SchoolId AND SectionName='A';
        `);
    const sectionMasterId = master.recordset[0]?.SectionMasterId;
    if (!sectionMasterId) return null;

    const created = await pool.request()
        .input('SchoolId', sql.Int, schoolId)
        .input('ClassId', sql.Int, classId)
        .input('StreamId', sql.Int, streamId)
        .input('SectionMasterId', sql.Int, sectionMasterId)
        .query(`
        INSERT INTO dbo.Sections
            (SchoolId,ClassId,StreamId,SectionMasterId,SectionName,IsActive)
        OUTPUT INSERTED.SectionId
        VALUES (@SchoolId,@ClassId,@StreamId,@SectionMasterId,'A',1);
        `);
    return created.recordset[0]?.SectionId || null;
};

const createStudent = async (req, res) => {
    try {
        const schoolId = req.user.schoolId;
        const fullName = typeof req.body.fullName === 'string' ? req.body.fullName.trim() : '';
        const fatherName = typeof req.body.fatherName === 'string' ? req.body.fatherName.trim() : '';
        const admissionNumber = typeof req.body.admissionNumber === 'string' ? req.body.admissionNumber.trim() : '';
        const rollNumber = typeof req.body.rollNumber === 'string' ? req.body.rollNumber.trim() : '';
        const classId = Number(req.body.classId);
        const streamId = Number(req.body.streamId);
        if (!schoolId) return res.status(403).json({ success: false, message: 'School not assigned to this account.' });
        if (!fullName || !fatherName || !admissionNumber || !rollNumber || !Number.isInteger(classId) || !Number.isInteger(streamId) || classId <= 0 || streamId <= 0) {
            return res.status(400).json({ success: false, message: 'Name, father name, admission number, roll number, class, and stream are required.' });
        }
        const pool = await poolPromise;
        const valid = await pool.request()
            .input('SchoolId', sql.Int, schoolId).input('ClassId', sql.Int, classId).input('StreamId', sql.Int, streamId)
            .query(`
                SELECT 1 FROM dbo.Classes C
                INNER JOIN dbo.ClassStreams CS ON CS.SchoolId=C.SchoolId AND CS.ClassId=C.ClassId
                INNER JOIN dbo.Streams ST ON ST.SchoolId=CS.SchoolId AND ST.StreamId=CS.StreamId
                WHERE C.SchoolId=@SchoolId AND C.ClassId=@ClassId AND C.IsActive=1
                  AND ST.StreamId=@StreamId AND ST.IsActive=1
            `);
        if (!valid.recordset.length) return res.status(400).json({ success: false, message: 'The selected stream does not belong to this class.' });

        const sectionId = await findCompatibleSection(pool, schoolId, classId, streamId);
        if (!sectionId) return res.status(409).json({ success: false, message: 'Unable to prepare a section for this class and stream.' });

        const result = await pool.request()
            .input('SchoolId', sql.Int, schoolId).input('ClassId', sql.Int, classId)
            .input('StreamId', sql.Int, streamId).input('SectionId', sql.Int, sectionId)
            .input('AdmissionNumber', sql.NVarChar(50), admissionNumber).input('RollNumber', sql.NVarChar(30), rollNumber)
            .input('FullName', sql.NVarChar(200), fullName).input('FatherName', sql.NVarChar(200), fatherName)
            .query(`
                INSERT INTO dbo.Students (SchoolId,ClassId,StreamId,SectionId,AdmissionNumber,RollNumber,FullName,FatherName)
                OUTPUT INSERTED.*
                VALUES (@SchoolId,@ClassId,@StreamId,@SectionId,@AdmissionNumber,@RollNumber,@FullName,@FatherName)
            `);
        return res.status(201).json({ success: true, message: 'Student registered successfully.', student: result.recordset[0] });
    } catch (error) {
        console.error('Create Student Error:', error);
        if (error.number === 2601 || error.number === 2627) return res.status(409).json({ success: false, message: 'Admission number or roll number already exists.' });
        return res.status(500).json({ success: false, message: 'Unable to register student.' });
    }
};

const getStudents = async (req, res) => {
    try {
        const pool = await poolPromise;
        const result = await pool.request()
            .input('SchoolId', sql.Int, req.user.schoolId)
            .query(`
                SELECT ST.StudentId, ST.AdmissionNumber, ST.RollNumber, ST.FullName, ST.FatherName,
                       ST.ClassId, C.ClassName, ST.StreamId, STR.StreamName, ST.IsActive
                FROM dbo.Students ST
                INNER JOIN dbo.Classes C ON C.ClassId=ST.ClassId AND C.SchoolId=ST.SchoolId
                LEFT JOIN dbo.Streams STR ON STR.StreamId=ST.StreamId AND STR.SchoolId=ST.SchoolId
                WHERE ST.SchoolId=@SchoolId
                ORDER BY C.DisplayOrder, C.ClassName, ST.RollNumber, ST.FullName
            `);
        return res.status(200).json({ success: true, students: result.recordset });
    } catch (error) {
        console.error('Get Students Error:', error);
        return res.status(500).json({ success: false, message: 'Unable to load students.' });
    }
};

const getStudentsByClass = async (req, res) => {
    try {
        const pool = await poolPromise;
        const result = await pool.request()
            .input('SchoolId', sql.Int, req.user.schoolId)
            .input('ClassId', sql.Int, Number(req.params.classId))
            .input('StreamId', sql.Int, req.query.streamId ? Number(req.query.streamId) : null)
            .query(`
                SELECT StudentId,AdmissionNumber,RollNumber,FullName,FatherName
                FROM dbo.Students
                WHERE SchoolId=@SchoolId AND ClassId=@ClassId AND IsActive=1
                  AND (@StreamId IS NULL OR StreamId=@StreamId)
                ORDER BY RollNumber,FullName
            `);
        return res.status(200).json({ success: true, students: result.recordset });
    } catch (error) {
        console.error('Get Students By Class Error:', error);
        return res.status(500).json({ success: false, message: 'Unable to load students.' });
    }
};

const updateStudent = async (req, res) => {
    try {
        const studentId = Number(req.params.studentId);
        const fullName = typeof req.body.fullName === 'string' ? req.body.fullName.trim() : '';
        const fatherName = typeof req.body.fatherName === 'string' ? req.body.fatherName.trim() : '';
        const admissionNumber = typeof req.body.admissionNumber === 'string' ? req.body.admissionNumber.trim() : '';
        const rollNumber = typeof req.body.rollNumber === 'string' ? req.body.rollNumber.trim() : '';
        const classId = Number(req.body.classId);
        const streamId = Number(req.body.streamId);
        if (!studentId || !fullName || !fatherName || !admissionNumber || !rollNumber || classId <= 0 || streamId <= 0) {
            return res.status(400).json({ success: false, message: 'Name, father name, admission number, roll number, class, and stream are required.' });
        }
        const pool = await poolPromise;
        const valid = await pool.request()
            .input('SchoolId', sql.Int, req.user.schoolId).input('ClassId', sql.Int, classId).input('StreamId', sql.Int, streamId)
            .query(`
                SELECT 1 FROM dbo.ClassStreams CS
                INNER JOIN dbo.Classes C ON C.SchoolId=CS.SchoolId AND C.ClassId=CS.ClassId
                INNER JOIN dbo.Streams ST ON ST.SchoolId=CS.SchoolId AND ST.StreamId=CS.StreamId
                WHERE CS.SchoolId=@SchoolId AND CS.ClassId=@ClassId AND CS.StreamId=@StreamId
                  AND C.IsActive=1 AND ST.IsActive=1
            `);
        if (!valid.recordset.length) return res.status(400).json({ success: false, message: 'The selected stream does not belong to this class.' });
        const sectionId = await findCompatibleSection(pool, req.user.schoolId, classId, streamId);
        if (!sectionId) return res.status(409).json({ success: false, message: 'No compatible section exists for this class and stream.' });
        const result = await pool.request()
            .input('StudentId', sql.Int, studentId).input('SchoolId', sql.Int, req.user.schoolId)
            .input('ClassId', sql.Int, classId).input('StreamId', sql.Int, streamId).input('SectionId', sql.Int, sectionId)
            .input('AdmissionNumber', sql.NVarChar(50), admissionNumber).input('RollNumber', sql.NVarChar(30), rollNumber)
            .input('FullName', sql.NVarChar(200), fullName).input('FatherName', sql.NVarChar(200), fatherName)
            .query(`
                UPDATE dbo.Students SET ClassId=@ClassId, StreamId=@StreamId, SectionId=@SectionId,
                    AdmissionNumber=@AdmissionNumber, RollNumber=@RollNumber, FullName=@FullName, FatherName=@FatherName
                WHERE StudentId=@StudentId AND SchoolId=@SchoolId;
                SELECT @@ROWCOUNT AS AffectedRows;
            `);
        if (!result.recordset[0].AffectedRows) return res.status(404).json({ success: false, message: 'Student not found.' });
        return res.status(200).json({ success: true, message: 'Student updated successfully.' });
    } catch (error) {
        console.error('Update Student Error:', error);
        if (error.number === 2601 || error.number === 2627) return res.status(409).json({ success: false, message: 'Admission number or roll number already exists.' });
        return res.status(500).json({ success: false, message: 'Unable to update student.' });
    }
};

const setStudentActive = async (req, res, active) => {
    const pool = await poolPromise;
    const result = await pool.request()
        .input('StudentId', sql.Int, Number(req.params.studentId)).input('SchoolId', sql.Int, req.user.schoolId)
        .input('IsActive', sql.Bit, active)
        .query(`UPDATE dbo.Students SET IsActive=@IsActive WHERE StudentId=@StudentId AND SchoolId=@SchoolId;
                SELECT @@ROWCOUNT AS AffectedRows;`);
    if (!result.recordset[0].AffectedRows) return res.status(404).json({ success: false, message: 'Student not found.' });
    return res.status(200).json({ success: true, message: active ? 'Student restored successfully.' : 'Student removed successfully.' });
};
const deactivateStudent = (req, res) => setStudentActive(req, res, false);
const activateStudent = (req, res) => setStudentActive(req, res, true);

const deleteStudent = async (req, res) => {
    try {
        const pool = await poolPromise;
        const result = await pool.request()
            .input('StudentId', sql.Int, Number(req.params.studentId)).input('SchoolId', sql.Int, req.user.schoolId)
            .query(`DELETE FROM dbo.Students WHERE StudentId=@StudentId AND SchoolId=@SchoolId;
                    SELECT @@ROWCOUNT AS AffectedRows;`);
        if (!result.recordset[0].AffectedRows) return res.status(404).json({ success: false, message: 'Student not found.' });
        return res.status(200).json({ success: true, message: 'Student deleted permanently.' });
    } catch (error) {
        if (error.number === 547) return res.status(409).json({ success: false, message: 'Student cannot be deleted because related records exist.' });
        return res.status(500).json({ success: false, message: 'Unable to delete student.' });
    }
};

module.exports = { createStudent, getStudents, getStudentsByClass, deactivateStudent, updateStudent, activateStudent, deleteStudent };
