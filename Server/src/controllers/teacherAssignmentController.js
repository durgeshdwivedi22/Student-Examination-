const { sql, poolPromise } = require('../config/db');

const positive = (value) => Number.isInteger(Number(value)) && Number(value) > 0;

const validateExamAssignment = async (request, schoolId, teacherId, examId) => {
    const result = await request
        .input('SchoolId', sql.Int, schoolId)
        .input('TeacherId', sql.Int, teacherId)
        .input('ExamId', sql.Int, examId)
        .query(`
            SELECT E.ExamId, E.ClassId, E.StreamId, E.SubjectId
            FROM dbo.Examinations E
            INNER JOIN dbo.Users U ON U.UserId=@TeacherId AND U.SchoolId=@SchoolId AND U.IsActive=1
            INNER JOIN dbo.UserRoles UR ON UR.UserId=U.UserId
            INNER JOIN dbo.Roles R ON R.RoleId=UR.RoleId AND R.RoleName='TEACHER'
            WHERE E.SchoolId=@SchoolId AND E.ExamId=@ExamId AND E.IsActive=1
              AND E.ClassId IS NOT NULL AND E.StreamId IS NOT NULL AND E.SubjectId IS NOT NULL
              AND EXISTS (
                  SELECT 1 FROM dbo.Subjects SU
                  WHERE SU.SchoolId=E.SchoolId AND SU.SubjectId=E.SubjectId
                    AND SU.ClassId=E.ClassId AND SU.StreamId=E.StreamId AND SU.IsActive=1
              )
        `);
    return result.recordset[0] || null;
};

const findCompatibleSection = async (pool, schoolId, classId, streamId) => {
    const result = await pool.request()
        .input('SchoolId', sql.Int, schoolId).input('ClassId', sql.Int, classId).input('StreamId', sql.Int, streamId)
        .query(`
            SELECT TOP 1 SectionId FROM dbo.Sections
            WHERE SchoolId=@SchoolId AND ClassId=@ClassId AND StreamId=@StreamId AND IsActive=1
            ORDER BY SectionId
        `);
    return result.recordset[0]?.SectionId || null;
};

const createAssignment = async (req, res) => {
    try {
        const schoolId = req.user.schoolId;
        const teacherId = Number(req.body.teacherId);
        const examId = Number(req.body.examId);
        if (!schoolId) return res.status(403).json({ success: false, message: 'School not assigned to this account.' });
        if (!positive(teacherId) || !positive(examId)) return res.status(400).json({ success: false, message: 'Examination and teacher are required.' });
        const pool = await poolPromise;
        const exam = await validateExamAssignment(pool.request(), schoolId, teacherId, examId);
        if (!exam) return res.status(400).json({ success: false, message: 'Invalid examination or teacher selection.' });
        const sectionId = await findCompatibleSection(pool, schoolId, exam.ClassId, exam.StreamId);
        if (!sectionId) return res.status(409).json({ success: false, message: 'No compatible section exists for this examination. Existing section records must be created.' });

        const existing = await pool.request()
            .input('SchoolId', sql.Int, schoolId).input('TeacherId', sql.Int, teacherId)
            .input('ClassId', sql.Int, exam.ClassId).input('SectionId', sql.Int, sectionId)
            .input('StreamId', sql.Int, exam.StreamId).input('SubjectId', sql.Int, exam.SubjectId)
            .query(`
                SELECT TOP 1 AssignmentId FROM dbo.TeacherAssignments
                WHERE SchoolId=@SchoolId AND TeacherId=@TeacherId AND ClassId=@ClassId
                  AND StreamId=@StreamId AND SectionId=@SectionId AND SubjectId=@SubjectId
            `);
        if (existing.recordset.length) {
            const restored = await pool.request()
                .input('AssignmentId', sql.Int, existing.recordset[0].AssignmentId)
                .input('SchoolId', sql.Int, schoolId).input('ExamId', sql.Int, examId)
                .input('StreamId', sql.Int, exam.StreamId)
                .query(`
                    UPDATE dbo.TeacherAssignments SET ExamId=@ExamId,StreamId=@StreamId,IsActive=1
                    WHERE AssignmentId=@AssignmentId AND SchoolId=@SchoolId;
                    SELECT * FROM dbo.TeacherAssignments WHERE AssignmentId=@AssignmentId AND SchoolId=@SchoolId;
                `);
            return res.status(200).json({ success:true,message:'Teacher assignment restored successfully.',assignment:restored.recordset[0] });
        }

        const result = await pool.request()
            .input('SchoolId', sql.Int, schoolId).input('TeacherId', sql.Int, teacherId)
            .input('ExamId', sql.Int, examId).input('ClassId', sql.Int, exam.ClassId)
            .input('StreamId', sql.Int, exam.StreamId).input('SectionId', sql.Int, sectionId)
            .input('SubjectId', sql.Int, exam.SubjectId)
            .query(`
                INSERT INTO dbo.TeacherAssignments
                    (SchoolId,TeacherId,ExamId,ClassId,StreamId,SectionId,SubjectId,IsActive)
                OUTPUT INSERTED.*
                VALUES (@SchoolId,@TeacherId,@ExamId,@ClassId,@StreamId,@SectionId,@SubjectId,1)
            `);
        return res.status(201).json({ success: true, message: 'Teacher assigned successfully.', assignment: result.recordset[0] });
    } catch (error) {
        console.error('Create Assignment Error:', error);
        if (error.number === 2601 || error.number === 2627) return res.status(409).json({ success: false, message: 'This teacher assignment already exists.' });
        return res.status(500).json({ success: false, message: 'Unable to assign teacher.' });
    }
};

const getAssignments = async (req, res) => {
    try {
        const pool = await poolPromise;
        const result = await pool.request()
            .input('SchoolId', sql.Int, req.user.schoolId)
            .query(`
                SELECT TA.AssignmentId,TA.TeacherId,TA.ExamId,TA.ClassId,TA.StreamId,TA.SectionId,TA.SubjectId,
                       U.FullName AS TeacherName,U.IsActive AS TeacherIsActive,
                       E.ExamName,C.ClassName,ST.StreamName,S.SectionName,SU.SubjectName,TA.IsActive
                FROM dbo.TeacherAssignments TA
                LEFT JOIN dbo.Users U ON U.UserId=TA.TeacherId AND U.SchoolId=TA.SchoolId
                LEFT JOIN dbo.Examinations E ON E.ExamId=TA.ExamId AND E.SchoolId=TA.SchoolId
                    AND E.ClassId=TA.ClassId AND E.StreamId=TA.StreamId AND E.SubjectId=TA.SubjectId
                LEFT JOIN dbo.Classes C ON C.ClassId=TA.ClassId AND C.SchoolId=TA.SchoolId
                LEFT JOIN dbo.Streams ST ON ST.StreamId=TA.StreamId AND ST.SchoolId=TA.SchoolId
                LEFT JOIN dbo.Sections S ON S.SectionId=TA.SectionId AND S.SchoolId=TA.SchoolId
                LEFT JOIN dbo.Subjects SU ON SU.SubjectId=TA.SubjectId AND SU.SchoolId=TA.SchoolId
                    AND SU.ClassId=TA.ClassId AND SU.StreamId=TA.StreamId
                WHERE TA.SchoolId=@SchoolId
                ORDER BY TA.AssignmentId DESC
            `);
        return res.status(200).json({ success: true, assignments: result.recordset });
    } catch (error) {
        console.error('Get Assignments Error:', error);
        return res.status(500).json({ success: false, message: 'Unable to load teacher assignments.' });
    }
};

const getMyAssignments = async (req, res) => {
    try {
        const pool = await poolPromise;
        const result = await pool.request()
            .input('SchoolId', sql.Int, req.user.schoolId).input('TeacherId', sql.Int, req.user.userId)
            .query(`
                SELECT TA.AssignmentId,TA.ExamId,TA.ClassId,TA.StreamId,TA.SectionId,TA.SubjectId,
                       E.ExamName,C.ClassName,ST.StreamName,S.SectionName,SU.SubjectName,SU.MaximumMarks
                FROM dbo.TeacherAssignments TA
                LEFT JOIN dbo.Examinations E ON E.ExamId=TA.ExamId AND E.SchoolId=TA.SchoolId
                    AND E.ClassId=TA.ClassId AND E.StreamId=TA.StreamId AND E.SubjectId=TA.SubjectId
                LEFT JOIN dbo.Classes C ON C.ClassId=TA.ClassId AND C.SchoolId=TA.SchoolId
                LEFT JOIN dbo.Streams ST ON ST.StreamId=TA.StreamId AND ST.SchoolId=TA.SchoolId
                LEFT JOIN dbo.Sections S ON S.SectionId=TA.SectionId AND S.SchoolId=TA.SchoolId
                LEFT JOIN dbo.Subjects SU ON SU.SubjectId=TA.SubjectId AND SU.SchoolId=TA.SchoolId
                    AND SU.ClassId=TA.ClassId AND SU.StreamId=TA.StreamId
                WHERE TA.SchoolId=@SchoolId AND TA.TeacherId=@TeacherId AND TA.IsActive=1
                ORDER BY C.DisplayOrder,E.ExamName,SU.SubjectName
            `);
        return res.status(200).json({ success: true, assignments: result.recordset });
    } catch (error) {
        console.error('Get My Assignments Error:', error);
        return res.status(500).json({ success: false, message: 'Unable to load assigned examinations.' });
    }
};

const getStudentsForAssignment = async (req, res) => {
    try {
        const pool = await poolPromise;
        const result = await pool.request()
            .input('SchoolId', sql.Int, req.user.schoolId).input('TeacherId', sql.Int, req.user.userId)
            .input('AssignmentId', sql.Int, Number(req.params.assignmentId))
            .query(`
                SELECT ST.StudentId,ST.AdmissionNumber,ST.RollNumber,ST.FullName,ST.FatherName
                FROM dbo.TeacherAssignments TA
                INNER JOIN dbo.Students ST
                    ON ST.SchoolId=TA.SchoolId AND ST.ClassId=TA.ClassId AND ST.StreamId=TA.StreamId
                   AND ST.SectionId=TA.SectionId
                WHERE TA.SchoolId=@SchoolId AND TA.TeacherId=@TeacherId
                  AND TA.AssignmentId=@AssignmentId AND TA.IsActive=1 AND ST.IsActive=1
                ORDER BY ST.RollNumber,ST.FullName
            `);
        return res.status(200).json({ success: true, students: result.recordset });
    } catch (error) {
        console.error('Get Assignment Students Error:', error);
        return res.status(500).json({ success: false, message: 'Unable to load assigned students.' });
    }
};

const updateAssignment = async (req, res) => {
    try {
        const assignmentId = Number(req.params.assignmentId);
        const teacherId = Number(req.body.teacherId);
        const examId = Number(req.body.examId);
        if (!positive(assignmentId) || !positive(teacherId) || !positive(examId)) return res.status(400).json({ success:false,message:'Assignment, examination, and teacher are required.' });
        const pool = await poolPromise;
        const exam = await validateExamAssignment(pool.request(), req.user.schoolId, teacherId, examId);
        if (!exam) return res.status(400).json({ success:false,message:'Invalid examination or teacher selection.' });
        const sectionId = await findCompatibleSection(pool, req.user.schoolId, exam.ClassId, exam.StreamId);
        if (!sectionId) return res.status(409).json({ success:false,message:'No compatible section exists for this examination.' });
        const result = await pool.request()
            .input('AssignmentId',sql.Int,assignmentId).input('SchoolId',sql.Int,req.user.schoolId)
            .input('TeacherId',sql.Int,teacherId).input('ExamId',sql.Int,examId)
            .input('ClassId',sql.Int,exam.ClassId).input('StreamId',sql.Int,exam.StreamId)
            .input('SectionId',sql.Int,sectionId).input('SubjectId',sql.Int,exam.SubjectId)
            .query(`UPDATE dbo.TeacherAssignments SET TeacherId=@TeacherId,ExamId=@ExamId,ClassId=@ClassId,StreamId=@StreamId,SectionId=@SectionId,SubjectId=@SubjectId
                    WHERE AssignmentId=@AssignmentId AND SchoolId=@SchoolId;
                    SELECT @@ROWCOUNT AS AffectedRows;`);
        if (!result.recordset[0].AffectedRows) return res.status(404).json({ success:false,message:'Assignment not found.' });
        return res.status(200).json({ success:true,message:'Teacher assignment updated successfully.' });
    } catch (error) {
        if (error.number === 2601 || error.number === 2627) return res.status(409).json({success:false,message:'This teacher assignment already exists.'});
        console.error('Update Assignment Error:',error);
        return res.status(500).json({success:false,message:'Unable to update teacher assignment.'});
    }
};

const setAssignmentActive = async (req,res,active) => {
    const pool=await poolPromise;
    const result=await pool.request()
        .input('AssignmentId',sql.Int,Number(req.params.assignmentId)).input('SchoolId',sql.Int,req.user.schoolId)
        .input('IsActive',sql.Bit,active)
        .query(`UPDATE dbo.TeacherAssignments SET IsActive=@IsActive WHERE AssignmentId=@AssignmentId AND SchoolId=@SchoolId;
                SELECT @@ROWCOUNT AS AffectedRows;`);
    if(!result.recordset[0].AffectedRows)return res.status(404).json({success:false,message:'Assignment not found.'});
    return res.status(200).json({success:true,message:active?'Teacher assignment restored successfully.':'Teacher assignment removed successfully.'});
};
const deactivateAssignment=(req,res)=>setAssignmentActive(req,res,false);
const activateAssignment=(req,res)=>setAssignmentActive(req,res,true);

const deleteAssignment=async(req,res)=>{
    try{
        const pool=await poolPromise;
        const result=await pool.request()
            .input('AssignmentId',sql.Int,Number(req.params.assignmentId)).input('SchoolId',sql.Int,req.user.schoolId)
            .query(`DELETE FROM dbo.TeacherAssignments WHERE AssignmentId=@AssignmentId AND SchoolId=@SchoolId;
                    SELECT @@ROWCOUNT AS AffectedRows;`);
        if(!result.recordset[0].AffectedRows)return res.status(404).json({success:false,message:'Assignment not found.'});
        return res.status(200).json({success:true,message:'Teacher assignment deleted permanently.'});
    }catch(error){
        if(error.number===547)return res.status(409).json({success:false,message:'Assignment cannot be deleted because related records exist.'});
        return res.status(500).json({success:false,message:'Unable to delete teacher assignment.'});
    }
};

module.exports={getMyAssignments,getStudentsForAssignment,createAssignment,getAssignments,deactivateAssignment,activateAssignment,updateAssignment,deleteAssignment};
