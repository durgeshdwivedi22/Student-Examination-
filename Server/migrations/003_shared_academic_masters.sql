IF OBJECT_ID('dbo.SectionMasters', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.SectionMasters (
        SectionMasterId INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_SectionMasters PRIMARY KEY,
        SchoolId INT NOT NULL,
        SectionName NVARCHAR(50) NOT NULL,
        IsActive BIT NOT NULL CONSTRAINT DF_SectionMasters_IsActive DEFAULT (1),
        CreatedAt DATETIME2 NOT NULL CONSTRAINT DF_SectionMasters_CreatedAt DEFAULT (SYSDATETIME()),
        CONSTRAINT FK_SectionMasters_Schools FOREIGN KEY (SchoolId) REFERENCES dbo.Schools(SchoolId),
        CONSTRAINT UQ_SectionMasters_School_Name UNIQUE (SchoolId, SectionName),
        CONSTRAINT UQ_SectionMasters_School_Id UNIQUE (SchoolId, SectionMasterId)
    );
END;
GO

IF OBJECT_ID('dbo.SubjectMasters', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.SubjectMasters (
        SubjectMasterId INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_SubjectMasters PRIMARY KEY,
        SchoolId INT NOT NULL,
        SubjectName NVARCHAR(150) NOT NULL,
        SubjectCode NVARCHAR(50) NULL,
        MaximumMarks INT NOT NULL CONSTRAINT DF_SubjectMasters_MaximumMarks DEFAULT (100),
        IsActive BIT NOT NULL CONSTRAINT DF_SubjectMasters_IsActive DEFAULT (1),
        CreatedAt DATETIME2 NOT NULL CONSTRAINT DF_SubjectMasters_CreatedAt DEFAULT (SYSDATETIME()),
        CONSTRAINT FK_SubjectMasters_Schools FOREIGN KEY (SchoolId) REFERENCES dbo.Schools(SchoolId),
        CONSTRAINT UQ_SubjectMasters_School_Name UNIQUE (SchoolId, SubjectName),
        CONSTRAINT UQ_SubjectMasters_School_Id UNIQUE (SchoolId, SubjectMasterId)
    );
END;
GO

IF COL_LENGTH('dbo.Sections', 'SectionMasterId') IS NULL
    ALTER TABLE dbo.Sections ADD SectionMasterId INT NULL;
GO

;WITH SectionNames AS (
    SELECT SchoolId, LTRIM(RTRIM(SectionName)) AS SectionName
    FROM dbo.Sections
    GROUP BY SchoolId, LTRIM(RTRIM(SectionName))
)
INSERT INTO dbo.SectionMasters (SchoolId, SectionName)
SELECT N.SchoolId, N.SectionName
FROM SectionNames N
WHERE NOT EXISTS (
    SELECT 1 FROM dbo.SectionMasters M
    WHERE M.SchoolId = N.SchoolId AND M.SectionName = N.SectionName
);
GO

UPDATE S
SET SectionMasterId = M.SectionMasterId
FROM dbo.Sections S
INNER JOIN dbo.SectionMasters M
    ON M.SchoolId = S.SchoolId
    AND M.SectionName = LTRIM(RTRIM(S.SectionName))
WHERE S.SectionMasterId IS NULL;
GO

IF EXISTS (SELECT 1 FROM dbo.Sections WHERE SectionMasterId IS NULL)
    THROW 50002, 'Could not map every existing section to a section master.', 1;
GO

IF COL_LENGTH('dbo.Sections', 'SectionMasterId') IS NOT NULL
   AND EXISTS (
       SELECT 1 FROM sys.columns
       WHERE object_id = OBJECT_ID('dbo.Sections')
         AND name = 'SectionMasterId' AND is_nullable = 1
   )
    ALTER TABLE dbo.Sections ALTER COLUMN SectionMasterId INT NOT NULL;
GO

IF NOT EXISTS (
    SELECT 1 FROM sys.foreign_keys WHERE name = 'FK_Sections_SectionMasters'
      AND parent_object_id = OBJECT_ID('dbo.Sections')
)
    ALTER TABLE dbo.Sections ADD CONSTRAINT FK_Sections_SectionMasters
        FOREIGN KEY (SchoolId, SectionMasterId)
        REFERENCES dbo.SectionMasters(SchoolId, SectionMasterId);
GO

IF COL_LENGTH('dbo.Subjects', 'SubjectMasterId') IS NULL
    ALTER TABLE dbo.Subjects ADD SubjectMasterId INT NULL;
GO

;WITH SubjectNames AS (
    SELECT SchoolId, SubjectName, MIN(SubjectCode) AS SubjectCode,
           MIN(MaximumMarks) AS MaximumMarks
    FROM dbo.Subjects
    GROUP BY SchoolId, SubjectName
)
INSERT INTO dbo.SubjectMasters (SchoolId, SubjectName, SubjectCode, MaximumMarks)
SELECT N.SchoolId, N.SubjectName, N.SubjectCode, N.MaximumMarks
FROM SubjectNames N
WHERE NOT EXISTS (
    SELECT 1 FROM dbo.SubjectMasters M
    WHERE M.SchoolId = N.SchoolId AND M.SubjectName = N.SubjectName
);
GO

UPDATE S
SET SubjectMasterId = M.SubjectMasterId
FROM dbo.Subjects S
INNER JOIN dbo.SubjectMasters M
    ON M.SchoolId = S.SchoolId
    AND M.SubjectName = S.SubjectName
WHERE S.SubjectMasterId IS NULL;
GO

IF EXISTS (SELECT 1 FROM dbo.Subjects WHERE SubjectMasterId IS NULL)
    THROW 50003, 'Could not map every existing subject to a subject master.', 1;
GO

IF EXISTS (
    SELECT 1 FROM sys.columns
    WHERE object_id = OBJECT_ID('dbo.Subjects')
      AND name = 'SubjectMasterId' AND is_nullable = 1
)
    ALTER TABLE dbo.Subjects ALTER COLUMN SubjectMasterId INT NOT NULL;
GO

IF NOT EXISTS (
    SELECT 1 FROM sys.foreign_keys WHERE name = 'FK_Subjects_SubjectMasters'
      AND parent_object_id = OBJECT_ID('dbo.Subjects')
)
    ALTER TABLE dbo.Subjects ADD CONSTRAINT FK_Subjects_SubjectMasters
        FOREIGN KEY (SchoolId, SubjectMasterId)
        REFERENCES dbo.SubjectMasters(SchoolId, SubjectMasterId);
