IF COL_LENGTH('dbo.Students', 'FatherName') IS NULL
    ALTER TABLE dbo.Students ADD FatherName NVARCHAR(200) NULL;
GO
