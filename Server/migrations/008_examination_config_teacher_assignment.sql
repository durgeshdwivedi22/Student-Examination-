IF COL_LENGTH('dbo.Examinations', 'ClassId') IS NULL
    ALTER TABLE dbo.Examinations ADD ClassId INT NULL;
GO

IF COL_LENGTH('dbo.Examinations', 'StreamId') IS NULL
    ALTER TABLE dbo.Examinations ADD StreamId INT NULL;
GO

IF COL_LENGTH('dbo.Examinations', 'SubjectId') IS NULL
    ALTER TABLE dbo.Examinations ADD SubjectId INT NULL;
GO

IF NOT EXISTS (
    SELECT 1 FROM sys.foreign_keys
    WHERE name = 'FK_Examinations_ClassStreams'
      AND parent_object_id = OBJECT_ID('dbo.Examinations')
)
    ALTER TABLE dbo.Examinations ADD CONSTRAINT FK_Examinations_ClassStreams
        FOREIGN KEY (SchoolId, ClassId, StreamId)
        REFERENCES dbo.ClassStreams(SchoolId, ClassId, StreamId);
GO

IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE name = 'UQ_Examinations_Config'
      AND object_id = OBJECT_ID('dbo.Examinations')
)
    CREATE UNIQUE INDEX UQ_Examinations_Config
        ON dbo.Examinations(SchoolId, ExamName, ClassId, StreamId, SubjectId)
        WHERE ClassId IS NOT NULL AND StreamId IS NOT NULL AND SubjectId IS NOT NULL;
GO

IF COL_LENGTH('dbo.TeacherAssignments', 'ExamId') IS NULL
    ALTER TABLE dbo.TeacherAssignments ADD ExamId INT NULL;
GO

IF COL_LENGTH('dbo.TeacherAssignments', 'StreamId') IS NULL
    ALTER TABLE dbo.TeacherAssignments ADD StreamId INT NULL;
GO

UPDATE TA
SET StreamId = S.StreamId
FROM dbo.TeacherAssignments TA
INNER JOIN dbo.Sections S
    ON S.SchoolId = TA.SchoolId
   AND S.SectionId = TA.SectionId
WHERE TA.StreamId IS NULL;
GO

UPDATE TA
SET ExamId = X.ExamId
FROM dbo.TeacherAssignments TA
OUTER APPLY (
    SELECT TOP 1 ES.ExamId
    FROM dbo.ExaminationSchedules ES
    WHERE ES.SchoolId = TA.SchoolId
      AND ES.ClassId = TA.ClassId
      AND ES.SectionId = TA.SectionId
      AND ES.SubjectId = TA.SubjectId
    ORDER BY ES.ExamId
) X
WHERE TA.ExamId IS NULL;
GO

IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE name = 'UQ_TeacherAssignments_Exam'
      AND object_id = OBJECT_ID('dbo.TeacherAssignments')
)
    CREATE UNIQUE INDEX UQ_TeacherAssignments_Exam
        ON dbo.TeacherAssignments(SchoolId, TeacherId, ExamId, SubjectId)
        WHERE ExamId IS NOT NULL AND IsActive = 1;
GO

IF COL_LENGTH('dbo.Subjects', 'MaximumMarks') IS NOT NULL
BEGIN
    UPDATE ES
    SET ES.MaximumMarks = SU.MaximumMarks
    FROM dbo.ExaminationSchedules ES
    INNER JOIN dbo.Subjects SU
        ON SU.SchoolId = ES.SchoolId
       AND SU.SubjectId = ES.SubjectId
    WHERE ES.MaximumMarks <> SU.MaximumMarks;
END;
GO

IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE name = 'UQ_Subjects_ClassStreamName'
      AND object_id = OBJECT_ID('dbo.Subjects')
)
    CREATE UNIQUE INDEX UQ_Subjects_ClassStreamName
        ON dbo.Subjects(SchoolId, ClassId, StreamId, SubjectName)
        WHERE StreamId IS NOT NULL;
GO
