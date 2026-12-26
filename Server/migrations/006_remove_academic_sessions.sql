IF EXISTS (
    SELECT 1 FROM sys.foreign_keys
    WHERE name = 'FK_Examinations_AcademicSessions'
      AND parent_object_id = OBJECT_ID('dbo.Examinations')
)
    ALTER TABLE dbo.Examinations DROP CONSTRAINT FK_Examinations_AcademicSessions;
GO

IF EXISTS (
    SELECT 1 FROM sys.foreign_keys
    WHERE name = 'FK_Classes_AcademicSessions'
      AND parent_object_id = OBJECT_ID('dbo.Classes')
)
    ALTER TABLE dbo.Classes DROP CONSTRAINT FK_Classes_AcademicSessions;
GO

IF EXISTS (
    SELECT 1 FROM sys.foreign_keys
    WHERE name = 'FK_AcademicStructureDrafts_Session'
      AND parent_object_id = OBJECT_ID('dbo.AcademicStructureDrafts')
)
    ALTER TABLE dbo.AcademicStructureDrafts DROP CONSTRAINT FK_AcademicStructureDrafts_Session;
GO

IF EXISTS (
    SELECT 1 FROM sys.key_constraints
    WHERE name = 'UQ_Examinations_School_Session_Name'
      AND parent_object_id = OBJECT_ID('dbo.Examinations')
)
    ALTER TABLE dbo.Examinations
        DROP CONSTRAINT UQ_Examinations_School_Session_Name;
GO

IF EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE name = 'UQ_Examinations_School_Session_Name'
      AND object_id = OBJECT_ID('dbo.Examinations')
)
    DROP INDEX UQ_Examinations_School_Session_Name ON dbo.Examinations;
GO

IF COL_LENGTH('dbo.Examinations', 'SessionId') IS NOT NULL
    ALTER TABLE dbo.Examinations DROP COLUMN SessionId;
GO

IF COL_LENGTH('dbo.Classes', 'SessionId') IS NOT NULL
    ALTER TABLE dbo.Classes DROP COLUMN SessionId;
GO

IF OBJECT_ID('dbo.AcademicStructureDrafts', 'U') IS NOT NULL
    DROP TABLE dbo.AcademicStructureDrafts;
GO

IF OBJECT_ID('dbo.AcademicSessions', 'U') IS NOT NULL
    DROP TABLE dbo.AcademicSessions;
GO
