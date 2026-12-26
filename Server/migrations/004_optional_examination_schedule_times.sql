IF OBJECT_ID('dbo.ExaminationSchedules', 'U') IS NOT NULL
   AND COL_LENGTH('dbo.ExaminationSchedules', 'StartTime') IS NOT NULL
   AND EXISTS (
       SELECT 1
       FROM sys.columns
       WHERE object_id = OBJECT_ID('dbo.ExaminationSchedules')
         AND name = 'StartTime'
         AND is_nullable = 0
   )
    ALTER TABLE dbo.ExaminationSchedules ALTER COLUMN StartTime TIME NULL;
GO

IF OBJECT_ID('dbo.ExaminationSchedules', 'U') IS NOT NULL
   AND COL_LENGTH('dbo.ExaminationSchedules', 'EndTime') IS NOT NULL
   AND EXISTS (
       SELECT 1
       FROM sys.columns
       WHERE object_id = OBJECT_ID('dbo.ExaminationSchedules')
         AND name = 'EndTime'
         AND is_nullable = 0
   )
    ALTER TABLE dbo.ExaminationSchedules ALTER COLUMN EndTime TIME NULL;
GO
