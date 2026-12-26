const bcrypt = require('bcryptjs');

const { sql, poolPromise } = require('../config/db');

// CREATE TEACHER
const createTeacher = async (req, res) => {

    const transaction = null;

    try {

        const { fullName, email, password } = req.body;

        const schoolId = req.user.schoolId;

        if (!fullName || !email || !password) {
            return res.status(400).json({
                success: false,
                message: "Full name, email and password are required"
            });
        }

        if (!schoolId) {
            return res.status(403).json({
                success: false,
                message: "School not assigned to this account"
            });
        }

        if (password.length < 6) {
            return res.status(400).json({
                success: false,
                message: "Password must contain at least 6 characters"
            });
        }

        const pool = await poolPromise;

        // Check duplicate email
        const existingUser = await pool.request()
            .input('Email', sql.NVarChar(300), email.trim())
            .query(`
                SELECT UserId
                FROM dbo.Users
                WHERE Email = @Email
            `);

        if (existingUser.recordset.length > 0) {
            return res.status(409).json({
                success: false,
                message: "Email already registered"
            });
        }

        // Find TEACHER role
        const roleResult = await pool.request()
            .input('RoleName', sql.NVarChar(50), 'TEACHER')
            .query(`
                SELECT RoleId
                FROM dbo.Roles
                WHERE RoleName = @RoleName
            `);

        if (roleResult.recordset.length === 0) {
            return res.status(500).json({
                success: false,
                message: "TEACHER role not found"
            });
        }

        const roleId = roleResult.recordset[0].RoleId;

        // Hash password
        const hashedPassword = await bcrypt.hash(password, 10);

        // Start transaction
        const teacherTransaction = new sql.Transaction(pool);

        await teacherTransaction.begin();

        try {

            // Insert teacher into Users
            const userResult = await teacherTransaction.request()
                .input('SchoolId', sql.Int, schoolId)
                .input('FullName', sql.NVarChar(300), fullName.trim())
                .input('Email', sql.NVarChar(300), email.trim())
                .input('PasswordHash', sql.NVarChar(255), hashedPassword)
                .query(`
                    INSERT INTO dbo.Users
                    (
                        SchoolId,
                        FullName,
                        Email,
                        PasswordHash,
                        IsActive,
                        CreatedAt
                    )
                    OUTPUT INSERTED.UserId
                    VALUES
                    (
                        @SchoolId,
                        @FullName,
                        @Email,
                        @PasswordHash,
                        1,
                        SYSDATETIME()
                    )
                `);

            const teacherId = userResult.recordset[0].UserId;

            // Assign TEACHER role
            await teacherTransaction.request()
                .input('UserId', sql.Int, teacherId)
                .input('RoleId', sql.Int, roleId)
                .query(`
                    INSERT INTO dbo.UserRoles (UserId, RoleId)
                    VALUES (@UserId, @RoleId)
                `);

            await teacherTransaction.commit();

            return res.status(201).json({
                success: true,
                message: "Teacher account created successfully",
                teacher: {
                    userId: teacherId,
                    fullName,
                    email,
                    role: "TEACHER",
                    schoolId
                }
            });

        } catch (error) {

            await teacherTransaction.rollback();
            throw error;

        }

    } catch (error) {

        console.error("Create Teacher Error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal Server Error"
        });

    }

};


// GET ALL TEACHERS
const getTeachers = async (req, res) => {

    try {

        const schoolId = req.user.schoolId;

        if (!schoolId) {
            return res.status(403).json({
                success: false,
                message: "School not assigned to this account"
            });
        }

        const pool = await poolPromise;

        const result = await pool.request()
            .input('SchoolId', sql.Int, schoolId)
            .query(`
                SELECT
                    U.UserId,
                    U.FullName,
                    U.Email,
                    U.IsActive,
                    U.CreatedAt,
                    R.RoleName
                FROM dbo.Users U
                INNER JOIN dbo.UserRoles UR
                    ON U.UserId = UR.UserId
                INNER JOIN dbo.Roles R
                    ON UR.RoleId = R.RoleId
                WHERE U.SchoolId = @SchoolId
                AND R.RoleName = 'TEACHER'
                ORDER BY U.UserId DESC
            `);

        return res.status(200).json({
            success: true,
            teachers: result.recordset
        });

    } catch (error) {

        console.error("Get Teachers Error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal Server Error"
        });

    }

};

const deactivateTeacher = async (req, res) => {
    let transaction;
    try {
        const teacherId = Number(req.params.teacherId);
        const schoolId = req.user.schoolId;
        if (!Number.isInteger(teacherId) || teacherId <= 0) {
            return res.status(400).json({ success: false, message: 'Invalid teacher ID.' });
        }
        if (!schoolId) {
            return res.status(403).json({ success: false, message: 'School not assigned to this account.' });
        }

        const pool = await poolPromise;
        transaction = new sql.Transaction(pool);
        await transaction.begin();

        const result = await transaction.request()
            .input('TeacherId', sql.Int, teacherId)
            .input('SchoolId', sql.Int, schoolId)
            .query(`
                UPDATE U
                SET IsActive = 0
                FROM dbo.Users AS U
                WHERE U.UserId = @TeacherId
                  AND U.SchoolId = @SchoolId
                  AND U.IsActive = 1
                  AND EXISTS (
                      SELECT 1 FROM dbo.UserRoles UR
                      INNER JOIN dbo.Roles R ON R.RoleId = UR.RoleId
                      WHERE UR.UserId = U.UserId AND R.RoleName = 'TEACHER'
                  );
                SELECT @@ROWCOUNT AS AffectedRows;
            `);

        if (result.recordset[0].AffectedRows === 0) {
            await transaction.rollback();
            return res.status(404).json({ success: false, message: 'Teacher not found in this school or already inactive.' });
        }

        await transaction.request()
            .input('TeacherId', sql.Int, teacherId)
            .input('SchoolId', sql.Int, schoolId)
            .query(`
                UPDATE dbo.TeacherAssignments
                SET IsActive = 0
                WHERE TeacherId = @TeacherId AND SchoolId = @SchoolId;
            `);

        await transaction.commit();
        return res.status(200).json({ success: true, message: 'Teacher removed successfully.' });
    } catch (error) {
        if (transaction && !transaction._aborted) {
            try {
                await transaction.rollback();
            } catch (rollbackError) {
                console.error('Remove Teacher Rollback Error:', rollbackError);
            }
        }
        console.error('Deactivate Teacher Error:', error);
        return res.status(500).json({ success: false, message: 'Unable to remove teacher.' });
    }
};

const activateTeacher = async (req, res) => {
    try {
        const teacherId = Number(req.params.teacherId);
        const schoolId = req.user.schoolId;
        if (!Number.isInteger(teacherId) || teacherId <= 0) {
            return res.status(400).json({ success: false, message: 'Invalid teacher ID.' });
        }
        if (!schoolId) {
            return res.status(403).json({ success: false, message: 'School not assigned to this account.' });
        }

        const result = await (await poolPromise).request()
            .input('TeacherId', sql.Int, teacherId)
            .input('SchoolId', sql.Int, schoolId)
            .query(`
                UPDATE U
                SET IsActive = 1
                FROM dbo.Users AS U
                WHERE U.UserId = @TeacherId
                  AND U.SchoolId = @SchoolId
                  AND U.IsActive = 0
                  AND EXISTS (
                      SELECT 1 FROM dbo.UserRoles UR
                      INNER JOIN dbo.Roles R ON R.RoleId = UR.RoleId
                      WHERE UR.UserId = U.UserId AND R.RoleName = 'TEACHER'
                  );
                SELECT @@ROWCOUNT AS AffectedRows;
            `);

        if (result.recordset[0].AffectedRows === 0) {
            return res.status(404).json({ success: false, message: 'Inactive teacher not found in this school.' });
        }
        return res.status(200).json({
            success: true,
            message: 'Teacher reactivated. Reassign classes and subjects before they can access teaching features.'
        });
    } catch (error) {
        console.error('Activate Teacher Error:', error);
        return res.status(500).json({ success: false, message: 'Unable to reactivate teacher.' });
    }
};

const updateTeacher = async (req, res) => {
    try {
        const teacherId = Number(req.params.teacherId);
        const schoolId = req.user.schoolId;
        const { fullName, email, password } = req.body;
        if (!Number.isInteger(teacherId) || teacherId <= 0) {
            return res.status(400).json({ success: false, message: 'Invalid teacher ID.' });
        }
        if (!fullName || !email) {
            return res.status(400).json({ success: false, message: 'Full name and email are required.' });
        }
        if (password && password.length < 6) {
            return res.status(400).json({ success: false, message: 'Password must contain at least 6 characters.' });
        }

        const pool = await poolPromise;
        const duplicate = await pool.request()
            .input('Email', sql.NVarChar(300), email.trim())
            .input('TeacherId', sql.Int, teacherId)
            .input('SchoolId', sql.Int, schoolId)
            .query(`
                SELECT UserId FROM dbo.Users
                WHERE Email = @Email AND UserId <> @TeacherId AND SchoolId = @SchoolId
            `);
        if (duplicate.recordset.length > 0) {
            return res.status(409).json({ success: false, message: 'Email already registered.' });
        }

        let passwordHash = null;
        if (password) passwordHash = await bcrypt.hash(password, 10);
        const result = await pool.request()
            .input('TeacherId', sql.Int, teacherId)
            .input('SchoolId', sql.Int, schoolId)
            .input('FullName', sql.NVarChar(300), fullName.trim())
            .input('Email', sql.NVarChar(300), email.trim())
            .input('PasswordHash', sql.NVarChar(255), passwordHash)
            .query(`
                UPDATE U
                SET FullName = @FullName,
                    Email = @Email,
                    PasswordHash = CASE WHEN @PasswordHash IS NULL THEN PasswordHash ELSE @PasswordHash END
                FROM dbo.Users U
                WHERE U.UserId = @TeacherId
                  AND U.SchoolId = @SchoolId
                  AND EXISTS (
                      SELECT 1 FROM dbo.UserRoles UR
                      INNER JOIN dbo.Roles R ON R.RoleId = UR.RoleId
                      WHERE UR.UserId = U.UserId AND R.RoleName = 'TEACHER'
                  );
                SELECT @@ROWCOUNT AS AffectedRows;
            `);
        if (result.recordset[0].AffectedRows === 0) {
            return res.status(404).json({ success: false, message: 'Teacher not found in this school.' });
        }
        return res.status(200).json({ success: true, message: 'Teacher updated successfully.' });
    } catch (error) {
        console.error('Update Teacher Error:', error);
        return res.status(500).json({ success: false, message: 'Unable to update teacher.' });
    }
};

const deleteTeacher = async (req, res) => {
    try {
        const teacherId = Number(req.params.teacherId);
        const schoolId = req.user.schoolId;
        const pool = await poolPromise;
        const result = await pool.request()
            .input('TeacherId', sql.Int, teacherId)
            .input('SchoolId', sql.Int, schoolId)
            .query(`
                DELETE UR FROM dbo.UserRoles UR
                INNER JOIN dbo.Roles R ON R.RoleId = UR.RoleId
                WHERE UR.UserId = @TeacherId AND R.RoleName = 'TEACHER';

                DELETE U FROM dbo.Users U
                WHERE U.UserId = @TeacherId
                  AND U.SchoolId = @SchoolId
                  AND NOT EXISTS (
                      SELECT 1 FROM dbo.UserRoles UR
                      INNER JOIN dbo.Roles R ON R.RoleId = UR.RoleId
                      WHERE UR.UserId = U.UserId
                  );
                SELECT @@ROWCOUNT AS AffectedRows;
            `);
        if (result.recordset[0].AffectedRows === 0) {
            return res.status(409).json({ success: false, message: 'Teacher cannot be deleted because assigned records still exist. Remove the teacher instead.' });
        }
        return res.status(200).json({ success: true, message: 'Teacher deleted permanently.' });
    } catch (error) {
        console.error('Delete Teacher Error:', error);
        if (error.number === 547) {
            return res.status(409).json({ success: false, message: 'Teacher cannot be deleted because assigned records still exist. Remove the teacher instead.' });
        }
        return res.status(500).json({ success: false, message: 'Unable to delete teacher.' });
    }
};

module.exports = {
    createTeacher,
    getTeachers,
    deactivateTeacher,
    activateTeacher,
    updateTeacher,
    deleteTeacher
};