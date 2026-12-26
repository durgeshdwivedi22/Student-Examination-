IF COL_LENGTH('dbo.StudentMarks', 'ObtainedMarks') IS NOT NULL
BEGIN
    IF EXISTS (
        SELECT 1 FROM sys.columns
        WHERE object_id=OBJECT_ID('dbo.StudentMarks')
          AND name='ObtainedMarks' AND is_nullable=0
    )
        ALTER TABLE dbo.StudentMarks ALTER COLUMN ObtainedMarks DECIMAL(6,2) NULL;
END;
GO
