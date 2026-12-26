const { sql, poolPromise } = require('../config/db');

const getExamResults = async (req, res) => {

    try {

        const schoolId = req.user.schoolId;

        const examId = parseInt(req.params.examId);
        const classId = parseInt(req.params.classId);
        const sectionId = parseInt(req.params.sectionId);

        if (!examId || !classId || !sectionId) {
            return res.status(400).json({
                success: false,
                message: "Invalid examination, class or section ID"
            });
        }

        const pool = await poolPromise;

        const result = await pool.request()

            .input('SchoolId', sql.Int, schoolId)
            .input('ExamId', sql.Int, examId)
            .input('ClassId', sql.Int, classId)
            .input('SectionId', sql.Int, sectionId)

            .query(`

                SELECT

                    S.StudentId,
                    S.AdmissionNumber,
                    S.RollNumber,
                    S.FullName,

                    COUNT(DISTINCT ES.ScheduleId) AS TotalSubjects,

                    COUNT(DISTINCT SM.ScheduleId) AS EnteredSubjects,

                    SUM(ISNULL(SM.ObtainedMarks, 0)) AS TotalObtainedMarks,

                    SUM(ES.MaximumMarks) AS TotalMaximumMarks,

                    SUM(ES.PassingMarks) AS TotalPassingMarks,

                    SUM(
                        CASE
                            WHEN SM.IsAbsent = 1 THEN 1
                            WHEN SM.MarkId IS NOT NULL
                                 AND SM.ObtainedMarks < ES.PassingMarks THEN 1
                            ELSE 0
                        END
                    ) AS FailedSubjects,

                    CASE

                        WHEN COUNT(DISTINCT SM.ScheduleId)
                             < COUNT(DISTINCT ES.ScheduleId)
                        THEN 'PENDING'

                        WHEN SUM(
                            CASE
                                WHEN SM.IsAbsent = 1 THEN 1
                                WHEN SM.MarkId IS NOT NULL
                                     AND SM.ObtainedMarks < ES.PassingMarks THEN 1
                                ELSE 0
                            END
                        ) > 0
                        THEN 'FAIL'

                        ELSE 'PASS'

                    END AS ResultStatus

                FROM dbo.Students S

                INNER JOIN dbo.ExaminationSchedules ES
                    ON S.SchoolId = ES.SchoolId
                    AND S.ClassId = ES.ClassId
                    AND S.SectionId = ES.SectionId

                LEFT JOIN dbo.StudentMarks SM
                    ON SM.ScheduleId = ES.ScheduleId
                    AND SM.StudentId = S.StudentId

                WHERE
                    S.SchoolId = @SchoolId
                    AND ES.SchoolId = @SchoolId
                    AND ES.ExamId = @ExamId
                    AND S.ClassId = @ClassId
                    AND S.SectionId = @SectionId
                    AND S.IsActive = 1
                    AND ES.IsActive = 1
                    AND EXISTS (
                        SELECT 1
                        FROM dbo.Examinations E
                        INNER JOIN dbo.Classes C
                            ON C.ClassId = ES.ClassId AND C.SchoolId = ES.SchoolId
                        WHERE E.ExamId = ES.ExamId AND E.SchoolId = ES.SchoolId
                    )

                GROUP BY
                    S.StudentId,
                    S.AdmissionNumber,
                    S.RollNumber,
                    S.FullName

                ORDER BY S.RollNumber

            `);

        const students = result.recordset.map(student => {

            const percentage = student.TotalMaximumMarks > 0
                ? (
                    student.TotalObtainedMarks /
                    student.TotalMaximumMarks
                ) * 100
                : 0;

            return {
                ...student,
                Percentage: Number(percentage.toFixed(2))
            };

        });

        return res.status(200).json({
            success: true,
            message: "Examination results fetched successfully",
            data: students
        });

    } catch (error) {

        console.error("Get Exam Results Error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal server error"
        });

    }

};
const getStudentResultDetails = async (req, res) => {

    try {

        const schoolId = req.user.schoolId;

        const examId = parseInt(req.params.examId);
        const studentId = parseInt(req.params.studentId);

        if (!examId || !studentId) {
            return res.status(400).json({
                success: false,
                message: "Invalid examination or student ID"
            });
        }

        const pool = await poolPromise;

        const result = await pool.request()

            .input('SchoolId', sql.Int, schoolId)
            .input('ExamId', sql.Int, examId)
            .input('StudentId', sql.Int, studentId)

            .query(`

                SELECT

                    S.StudentId,
                    S.FullName,
                    S.AdmissionNumber,
                    S.RollNumber,

                    E.ExamName,

                    Sub.SubjectName,

                    ES.ExamDate,
                    ES.MaximumMarks,
                    ES.PassingMarks,

                    SM.ObtainedMarks,
                    SM.IsAbsent,
                    SM.Remarks,

                    CASE
                        WHEN SM.MarkId IS NULL THEN 'PENDING'
                        WHEN SM.IsAbsent = 1 THEN 'ABSENT'
                        WHEN SM.ObtainedMarks < ES.PassingMarks THEN 'FAIL'
                        ELSE 'PASS'
                    END AS SubjectStatus

                FROM dbo.Students S

                INNER JOIN dbo.ExaminationSchedules ES
                    ON S.SchoolId = ES.SchoolId
                    AND S.ClassId = ES.ClassId
                    AND S.SectionId = ES.SectionId

                INNER JOIN dbo.Examinations E
                    ON ES.ExamId = E.ExamId

                INNER JOIN dbo.Subjects Sub
                    ON ES.SubjectId = Sub.SubjectId

                LEFT JOIN dbo.StudentMarks SM
                    ON SM.ScheduleId = ES.ScheduleId
                    AND SM.StudentId = S.StudentId

                WHERE
                    S.SchoolId = @SchoolId
                    AND S.StudentId = @StudentId
                    AND ES.ExamId = @ExamId
                    AND ES.IsActive = 1

                ORDER BY ES.ExamDate, Sub.SubjectName

            `);

        if (result.recordset.length === 0) {
            return res.status(404).json({
                success: false,
                message: "No examination records found for this student"
            });
        }

        return res.status(200).json({
            success: true,
            message: "Student result details fetched successfully",
            data: result.recordset
        });

    } catch (error) {

        console.error("Student Result Details Error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal server error"
        });

    }

};
const getReportCard = async (req, res) => {

    try {

        const schoolId = req.user.schoolId;
        const examId = parseInt(req.params.examId);
        const studentId = parseInt(req.params.studentId);

        if (!examId || !studentId) {
            return res.status(400).json({
                success: false,
                message: "Invalid examination or student ID"
            });
        }

        const pool = await poolPromise;

        const result = await pool.request()

            .input('SchoolId', sql.Int, schoolId)
            .input('ExamId', sql.Int, examId)
            .input('StudentId', sql.Int, studentId)

            .query(`

                SELECT
                    S.StudentId,
                    S.FullName,
                    S.AdmissionNumber,
                    S.RollNumber,

                    C.ClassName,
                    Sec.SectionName,

                    E.ExamName,
                    E.ExamType,

                    Sub.SubjectName,

                    ES.MaximumMarks,
                    ES.PassingMarks,

                    SM.ObtainedMarks,
                    SM.IsAbsent,

                    CASE
                        WHEN SM.MarkId IS NULL THEN 'PENDING'
                        WHEN SM.IsAbsent = 1 THEN 'ABSENT'
                        WHEN SM.ObtainedMarks < ES.PassingMarks THEN 'FAIL'
                        ELSE 'PASS'
                    END AS SubjectStatus

                FROM dbo.Students S

                INNER JOIN dbo.Classes C
                    ON S.ClassId = C.ClassId

                INNER JOIN dbo.Sections Sec
                    ON S.SectionId = Sec.SectionId

                INNER JOIN dbo.ExaminationSchedules ES
                    ON S.SchoolId = ES.SchoolId
                    AND S.ClassId = ES.ClassId
                    AND S.SectionId = ES.SectionId

                INNER JOIN dbo.Examinations E
                    ON ES.ExamId = E.ExamId

                INNER JOIN dbo.Subjects Sub
                    ON ES.SubjectId = Sub.SubjectId

                LEFT JOIN dbo.StudentMarks SM
                    ON SM.ScheduleId = ES.ScheduleId
                    AND SM.StudentId = S.StudentId

                WHERE
                    S.SchoolId = @SchoolId
                    AND S.StudentId = @StudentId
                    AND ES.ExamId = @ExamId
                    AND ES.IsActive = 1

                ORDER BY Sub.SubjectName

            `);

        if (result.recordset.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Report card not found"
            });
        }

        const subjects = result.recordset;

        const totalSubjects = subjects.length;

        const pendingSubjects = subjects.filter(
            s => s.SubjectStatus === 'PENDING'
        ).length;

        const failedSubjects = subjects.filter(
            s => s.SubjectStatus === 'FAIL' ||
                 s.SubjectStatus === 'ABSENT'
        ).length;

        const totalMaximumMarks = subjects.reduce(
            (sum, s) => sum + Number(s.MaximumMarks), 0
        );

        const totalObtainedMarks = subjects.reduce(
            (sum, s) => sum + (
                s.SubjectStatus === 'PENDING'
                    ? 0
                    : Number(s.ObtainedMarks)
            ), 0
        );

        const percentage = totalMaximumMarks > 0
            ? (totalObtainedMarks / totalMaximumMarks) * 100
            : 0;

        let grade = 'N/A';

        if (pendingSubjects === 0) {
            if (failedSubjects > 0) grade = 'F';
            else if (percentage >= 90) grade = 'A+';
            else if (percentage >= 80) grade = 'A';
            else if (percentage >= 70) grade = 'B';
            else if (percentage >= 60) grade = 'C';
            else if (percentage >= 50) grade = 'D';
            else grade = 'E';
        }

        let resultStatus = 'PENDING';

        if (pendingSubjects === 0) {
            resultStatus = failedSubjects > 0
                ? 'FAIL'
                : 'PASS';
        }

        return res.status(200).json({

            success: true,
            message: "Report card generated successfully",

            data: {

                student: {
                    studentId: subjects[0].StudentId,
                    name: subjects[0].FullName,
                    admissionNumber: subjects[0].AdmissionNumber,
                    rollNumber: subjects[0].RollNumber,
                    class: subjects[0].ClassName,
                    section: subjects[0].SectionName
                },

                examination: {
                    examName: subjects[0].ExamName,
                    examType: subjects[0].ExamType
                },

                subjects: subjects,

                summary: {
                    totalSubjects,
                    pendingSubjects,
                    failedSubjects,
                    totalMaximumMarks,
                    totalObtainedMarks,
                    percentage: Number(percentage.toFixed(2)),
                    grade,
                    resultStatus
                }

            }

        });

    } catch (error) {

        console.error("Report Card Error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal server error"
        });

    }

};
module.exports = {
    getExamResults,
    getStudentResultDetails,
    getReportCard
};