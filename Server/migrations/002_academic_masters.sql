IF OBJECT_ID('dbo.Streams', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.Streams (
        StreamId INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Streams PRIMARY KEY,
        SchoolId INT NOT NULL,
        StreamName NVARCHAR(100) NOT NULL,
        IsActive BIT NOT NULL CONSTRAINT DF_Streams_IsActive DEFAULT (1),
        CreatedAt DATETIME2 NOT NULL CONSTRAINT DF_Streams_CreatedAt DEFAULT (SYSDATETIME()),
        CONSTRAINT FK_Streams_Schools FOREIGN KEY (SchoolId) REFERENCES dbo.Schools(SchoolId),
        CONSTRAINT UQ_Streams_School_StreamName UNIQUE (SchoolId, StreamName),
        CONSTRAINT UQ_Streams_School_StreamId UNIQUE (SchoolId, StreamId)
    );
END;
GO

IF NOT EXISTS (
    SELECT 1 FROM sys.indexes WHERE name = 'UQ_Classes_School_ClassId'
      AND object_id = OBJECT_ID('dbo.Classes')
)
    CREATE UNIQUE INDEX UQ_Classes_School_ClassId ON dbo.Classes(SchoolId, ClassId);

IF OBJECT_ID('dbo.ClassStreams', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.ClassStreams (
        SchoolId INT NOT NULL,
        ClassId INT NOT NULL,
        StreamId INT NOT NULL,
        CreatedAt DATETIME2 NOT NULL CONSTRAINT DF_ClassStreams_CreatedAt DEFAULT (SYSDATETIME()),
        CONSTRAINT PK_ClassStreams PRIMARY KEY (SchoolId, ClassId, StreamId),
        CONSTRAINT FK_ClassStreams_Classes FOREIGN KEY (SchoolId, ClassId)
            REFERENCES dbo.Classes(SchoolId, ClassId),
        CONSTRAINT FK_ClassStreams_Streams FOREIGN KEY (SchoolId, StreamId)
            REFERENCES dbo.Streams(SchoolId, StreamId)
    );
END;
GO

IF COL_LENGTH('dbo.Sections', 'StreamId') IS NULL
    ALTER TABLE dbo.Sections ADD StreamId INT NULL;
GO

IF EXISTS (
    SELECT 1 FROM sys.key_constraints WHERE name = 'UQ_Sections_School_Class'
      AND parent_object_id = OBJECT_ID('dbo.Sections')
)
    ALTER TABLE dbo.Sections DROP CONSTRAINT UQ_Sections_School_Class;
ELSE IF EXISTS (
    SELECT 1 FROM sys.indexes WHERE name = 'UQ_Sections_School_Class'
      AND object_id = OBJECT_ID('dbo.Sections')
)
    DROP INDEX UQ_Sections_School_Class ON dbo.Sections;

IF NOT EXISTS (
    SELECT 1 FROM sys.indexes WHERE name = 'UQ_Sections_School_Class_Stream_Name'
      AND object_id = OBJECT_ID('dbo.Sections')
)
    CREATE UNIQUE INDEX UQ_Sections_School_Class_Stream_Name
        ON dbo.Sections(SchoolId, ClassId, StreamId, SectionName);

IF NOT EXISTS (
    SELECT 1 FROM sys.foreign_keys WHERE name = 'FK_Sections_ClassStreams'
      AND parent_object_id = OBJECT_ID('dbo.Sections')
)
    ALTER TABLE dbo.Sections ADD CONSTRAINT FK_Sections_ClassStreams
        FOREIGN KEY (SchoolId, ClassId, StreamId)
        REFERENCES dbo.ClassStreams(SchoolId, ClassId, StreamId);

IF NOT EXISTS (
    SELECT 1 FROM sys.indexes WHERE name = 'UQ_Sections_School_Class_Section_Stream'
      AND object_id = OBJECT_ID('dbo.Sections')
)
    CREATE UNIQUE INDEX UQ_Sections_School_Class_Section_Stream
        ON dbo.Sections(SchoolId, ClassId, SectionId, StreamId);

IF COL_LENGTH('dbo.Students', 'StreamId') IS NULL
    ALTER TABLE dbo.Students ADD StreamId INT NULL;
GO

IF NOT EXISTS (
    SELECT 1 FROM sys.foreign_keys WHERE name = 'FK_Students_ClassSectionStream'
      AND parent_object_id = OBJECT_ID('dbo.Students')
)
    ALTER TABLE dbo.Students ADD CONSTRAINT FK_Students_ClassSectionStream
        FOREIGN KEY (SchoolId, ClassId, SectionId, StreamId)
        REFERENCES dbo.Sections(SchoolId, ClassId, SectionId, StreamId);

IF OBJECT_ID('dbo.ExamTypes', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.ExamTypes (
        ExamTypeId INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_ExamTypes PRIMARY KEY,
        SchoolId INT NOT NULL,
        ExamTypeName NVARCHAR(100) NOT NULL,
        IsActive BIT NOT NULL CONSTRAINT DF_ExamTypes_IsActive DEFAULT (1),
        CreatedAt DATETIME2 NOT NULL CONSTRAINT DF_ExamTypes_CreatedAt DEFAULT (SYSDATETIME()),
        CONSTRAINT FK_ExamTypes_Schools FOREIGN KEY (SchoolId) REFERENCES dbo.Schools(SchoolId),
        CONSTRAINT UQ_ExamTypes_School_Name UNIQUE (SchoolId, ExamTypeName),
        CONSTRAINT UQ_ExamTypes_School_Id UNIQUE (SchoolId, ExamTypeId)
    );
END;
GO

IF COL_LENGTH('dbo.Examinations', 'ExamTypeId') IS NULL
    ALTER TABLE dbo.Examinations ADD ExamTypeId INT NULL;
GO

INSERT INTO dbo.ExamTypes (SchoolId, ExamTypeName)
SELECT DISTINCT E.SchoolId, COALESCE(NULLIF(LTRIM(RTRIM(E.ExamType)), ''), 'Other')
FROM dbo.Examinations E
WHERE NOT EXISTS (
    SELECT 1
    FROM dbo.ExamTypes ET
    WHERE ET.SchoolId = E.SchoolId
      AND ET.ExamTypeName = COALESCE(NULLIF(LTRIM(RTRIM(E.ExamType)), ''), 'Other')
);

UPDATE E
SET ExamTypeId = ET.ExamTypeId
FROM dbo.Examinations E
INNER JOIN dbo.ExamTypes ET
    ON ET.SchoolId = E.SchoolId
    AND ET.ExamTypeName = COALESCE(NULLIF(LTRIM(RTRIM(E.ExamType)), ''), 'Other')
WHERE E.ExamTypeId IS NULL;

IF EXISTS (SELECT 1 FROM dbo.Examinations WHERE ExamTypeId IS NULL)
    THROW 50001, 'Could not map every existing examination to an exam type.', 1;

IF NOT EXISTS (
    SELECT 1 FROM sys.foreign_keys WHERE name = 'FK_Examinations_ExamTypes'
      AND parent_object_id = OBJECT_ID('dbo.Examinations')
)
    ALTER TABLE dbo.Examinations ADD CONSTRAINT FK_Examinations_ExamTypes
        FOREIGN KEY (SchoolId, ExamTypeId)
        REFERENCES dbo.ExamTypes(SchoolId, ExamTypeId);

IF EXISTS (
    SELECT 1 FROM sys.columns
    WHERE object_id = OBJECT_ID('dbo.Examinations')
      AND name = 'ExamTypeId' AND is_nullable = 1
)
    ALTER TABLE dbo.Examinations ALTER COLUMN ExamTypeId INT NOT NULL;
