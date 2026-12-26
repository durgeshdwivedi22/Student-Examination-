IF EXISTS (
    SELECT 1
    FROM sys.check_constraints
    WHERE name = 'CK_TeacherAttendance_Status'
      AND parent_object_id = OBJECT_ID('dbo.TeacherAttendance')
)
    ALTER TABLE dbo.TeacherAttendance DROP CONSTRAINT CK_TeacherAttendance_Status;
GO

ALTER TABLE dbo.TeacherAttendance WITH CHECK
ADD CONSTRAINT CK_TeacherAttendance_Status
CHECK (AttendanceStatus IN ('PRESENT', 'ABSENT', 'ML'));
GO

IF COL_LENGTH('dbo.StudentMarks', 'StudentStatus') IS NULL
    ALTER TABLE dbo.StudentMarks ADD StudentStatus NVARCHAR(10) NOT NULL
        CONSTRAINT DF_StudentMarks_Status DEFAULT ('P');
GO

IF EXISTS (
    SELECT 1
    FROM sys.check_constraints
    WHERE name = 'CK_StudentMarks_Status'
      AND parent_object_id = OBJECT_ID('dbo.StudentMarks')
)
    ALTER TABLE dbo.StudentMarks DROP CONSTRAINT CK_StudentMarks_Status;
GO

ALTER TABLE dbo.StudentMarks WITH CHECK
ADD CONSTRAINT CK_StudentMarks_Status
CHECK (StudentStatus IN ('P', 'A', 'ML'));
GO
