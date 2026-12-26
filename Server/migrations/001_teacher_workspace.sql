IF OBJECT_ID('dbo.TeacherAttendance', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.TeacherAttendance (
        AttendanceId INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        SchoolId INT NOT NULL,
        ClassId INT NOT NULL,
        SectionId INT NOT NULL,
        StudentId INT NOT NULL,
        AttendanceDate DATE NOT NULL,
        AttendanceStatus NVARCHAR(20) NOT NULL,
        Remarks NVARCHAR(300) NULL,
        MarkedBy INT NOT NULL,
        CreatedAt DATETIME2 NOT NULL CONSTRAINT DF_TeacherAttendance_CreatedAt DEFAULT SYSDATETIME(),
        CONSTRAINT FK_TeacherAttendance_Schools FOREIGN KEY (SchoolId) REFERENCES dbo.Schools(SchoolId),
        CONSTRAINT FK_TeacherAttendance_Classes FOREIGN KEY (ClassId) REFERENCES dbo.Classes(ClassId),
        CONSTRAINT FK_TeacherAttendance_Sections FOREIGN KEY (SectionId) REFERENCES dbo.Sections(SectionId),
        CONSTRAINT FK_TeacherAttendance_Students FOREIGN KEY (StudentId) REFERENCES dbo.Students(StudentId),
        CONSTRAINT FK_TeacherAttendance_Users FOREIGN KEY (MarkedBy) REFERENCES dbo.Users(UserId),
        CONSTRAINT CK_TeacherAttendance_Status CHECK (AttendanceStatus IN ('PRESENT', 'ABSENT', 'LATE', 'EXCUSED')),
        CONSTRAINT UQ_TeacherAttendance_StudentDate UNIQUE (SchoolId, StudentId, AttendanceDate)
    );
END;

IF OBJECT_ID('dbo.TeacherTasks', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.TeacherTasks (
        TaskId INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        SchoolId INT NOT NULL,
        TeacherId INT NOT NULL,
        ClassId INT NOT NULL,
        SectionId INT NOT NULL,
        SubjectId INT NOT NULL,
        TaskType NVARCHAR(20) NOT NULL,
        Title NVARCHAR(200) NOT NULL,
        Description NVARCHAR(1000) NULL,
        DueDate DATE NULL,
        IsActive BIT NOT NULL CONSTRAINT DF_TeacherTasks_IsActive DEFAULT 1,
        CreatedAt DATETIME2 NOT NULL CONSTRAINT DF_TeacherTasks_CreatedAt DEFAULT SYSDATETIME(),
        CONSTRAINT FK_TeacherTasks_Schools FOREIGN KEY (SchoolId) REFERENCES dbo.Schools(SchoolId),
        CONSTRAINT FK_TeacherTasks_Users FOREIGN KEY (TeacherId) REFERENCES dbo.Users(UserId),
        CONSTRAINT FK_TeacherTasks_Classes FOREIGN KEY (ClassId) REFERENCES dbo.Classes(ClassId),
        CONSTRAINT FK_TeacherTasks_Sections FOREIGN KEY (SectionId) REFERENCES dbo.Sections(SectionId),
        CONSTRAINT FK_TeacherTasks_Subjects FOREIGN KEY (SubjectId) REFERENCES dbo.Subjects(SubjectId),
        CONSTRAINT CK_TeacherTasks_Type CHECK (TaskType IN ('HOMEWORK', 'CLASSWORK'))
    );
END;
