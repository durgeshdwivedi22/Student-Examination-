IF COL_LENGTH('dbo.StudentMarks', 'StudentStatus') IS NULL
    ALTER TABLE dbo.StudentMarks ADD StudentStatus NVARCHAR(10) NOT NULL
        CONSTRAINT DF_StudentMarks_Status DEFAULT ('P');
GO

IF NOT EXISTS (
    SELECT 1 FROM sys.check_constraints
    WHERE name='CK_StudentMarks_Status' AND parent_object_id=OBJECT_ID('dbo.StudentMarks')
)
    ALTER TABLE dbo.StudentMarks ADD CONSTRAINT CK_StudentMarks_Status
        CHECK (StudentStatus IN ('P','A','ML'));
GO

IF COL_LENGTH('dbo.StudentMarks', 'AssignmentId') IS NULL
    ALTER TABLE dbo.StudentMarks ADD AssignmentId INT NULL;
GO

IF COL_LENGTH('dbo.StudentMarks', 'ExamId') IS NULL
    ALTER TABLE dbo.StudentMarks ADD ExamId INT NULL;
GO

IF COL_LENGTH('dbo.StudentMarks', 'ClassId') IS NULL
    ALTER TABLE dbo.StudentMarks ADD ClassId INT NULL;
GO

IF COL_LENGTH('dbo.StudentMarks', 'StreamId') IS NULL
    ALTER TABLE dbo.StudentMarks ADD StreamId INT NULL;
GO

IF COL_LENGTH('dbo.StudentMarks', 'SubjectId') IS NULL
    ALTER TABLE dbo.StudentMarks ADD SubjectId INT NULL;
GO

IF EXISTS (
    SELECT 1 FROM sys.foreign_keys
    WHERE name='FK_StudentMarks_Schedules' AND parent_object_id=OBJECT_ID('dbo.StudentMarks')
)
    ALTER TABLE dbo.StudentMarks DROP CONSTRAINT FK_StudentMarks_Schedules;
GO

IF EXISTS (
    SELECT 1 FROM sys.columns
    WHERE object_id=OBJECT_ID('dbo.StudentMarks') AND name='ScheduleId' AND is_nullable=0
)
    ALTER TABLE dbo.StudentMarks ALTER COLUMN ScheduleId INT NULL;
GO

IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE name='UQ_TeacherAssignments_SchoolAssignment'
      AND object_id=OBJECT_ID('dbo.TeacherAssignments')
)
    CREATE UNIQUE INDEX UQ_TeacherAssignments_SchoolAssignment
        ON dbo.TeacherAssignments(SchoolId, AssignmentId);
GO

IF NOT EXISTS (
    SELECT 1 FROM sys.foreign_keys
    WHERE name='FK_StudentMarks_Assignments' AND parent_object_id=OBJECT_ID('dbo.StudentMarks')
)
    ALTER TABLE dbo.StudentMarks ADD CONSTRAINT FK_StudentMarks_Assignments
        FOREIGN KEY (SchoolId, AssignmentId)
        REFERENCES dbo.TeacherAssignments(SchoolId, AssignmentId);
GO

IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE name='UQ_StudentMarks_AssignmentStudent'
      AND object_id=OBJECT_ID('dbo.StudentMarks')
)
    CREATE UNIQUE INDEX UQ_StudentMarks_AssignmentStudent
        ON dbo.StudentMarks(SchoolId, AssignmentId, StudentId)
        WHERE AssignmentId IS NOT NULL;
GO
