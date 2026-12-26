const bcrypt = require('bcryptjs');

const { sql, poolPromise } = require('../config/db');

const createSchoolAdmin = async (req, res) => {

    try {

        const {
            schoolId,
            fullName,
            email,
            password
        } = req.body;

        // 1. Validate input

        if (!Number.isInteger(Number(schoolId)) || Number(schoolId) <= 0 ||
            typeof fullName !== 'string' || !fullName.trim() ||
            typeof email !== 'string' || !email.trim() ||
            typeof password !== 'string' || password.length < 6) {

            return res.status(400).json({
                success: false,
                message: "A school, full name, valid email and password of at least 6 characters are required"
            });

        }

        // 2. Connect database

        const pool = await poolPromise;

        // 3. Check whether school exists

        const school = await pool.request()
            .input('SchoolId', sql.Int, schoolId)
            .query(`
                SELECT SchoolId
                FROM dbo.Schools
                WHERE SchoolId = @SchoolId
                  AND IsActive = 1
            `);

        if (school.recordset.length === 0) {

            return res.status(404).json({
                success: false,
                message: "School not found"
            });

        }

        // 4. Check duplicate email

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

        // 5. Find SCHOOL_ADMIN role

        const roleResult = await pool.request()
            .input('RoleName', sql.NVarChar(100), 'SCHOOL_ADMIN')
            .query(`
                SELECT RoleId
                FROM dbo.Roles
                WHERE RoleName = @RoleName
            `);

        if (roleResult.recordset.length === 0) {

            return res.status(404).json({
                success: false,
                message: "SCHOOL_ADMIN role not found"
            });

        }

        const roleId = roleResult.recordset[0].RoleId;

        // 6. Hash password

        const hashedPassword = await bcrypt.hash(password, 10);

        // 7. Start transaction

        const transaction = new sql.Transaction(pool);

        await transaction.begin();

        try {

            // Insert user

            const userResult = await new sql.Request(transaction)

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

            const userId = userResult.recordset[0].UserId;

            // Assign SCHOOL_ADMIN role

            await new sql.Request(transaction)

                .input('UserId', sql.Int, userId)
                .input('RoleId', sql.Int, roleId)

                .query(`
                    INSERT INTO dbo.UserRoles
                    (
                        UserId,
                        RoleId
                    )

                    VALUES
                    (
                        @UserId,
                        @RoleId
                    )
                `);

            await transaction.commit();

            return res.status(201).json({

                success: true,

                message: "School Admin created successfully",

                admin: {
                    userId,
                    schoolId,
                    fullName,
                    email,
                    role: "SCHOOL_ADMIN"
                }

            });

        } catch (error) {

            await transaction.rollback();

            throw error;

        }

    }

    catch (error) {

        console.error("Create School Admin Error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal Server Error"
        });

    }

};

const getSchoolAdmins = async (req, res) => {
    try {
        const pool = await poolPromise;
        const result = await pool.request().query(`
            SELECT U.UserId, U.SchoolId, U.FullName, U.Email, U.IsActive, U.CreatedAt,
                   S.                   SchoolName, S.SchoolCode, S.IsActive AS SchoolIsActive
            FROM dbo.Users U
            INNER JOIN dbo.UserRoles UR ON UR.UserId = U.UserId
            INNER JOIN dbo.Roles R ON R.RoleId = UR.RoleId
            LEFT JOIN dbo.Schools S ON S.SchoolId = U.SchoolId
            WHERE R.RoleName = 'SCHOOL_ADMIN'
            ORDER BY U.CreatedAt DESC
        `);
        return res.status(200).json({ success: true, admins: result.recordset });
    } catch (error) {
        console.error('Get School Admins Error:', error);
        return res.status(500).json({ success: false, message: 'Unable to fetch school admins.' });
    }
};

const updateSchoolAdmin = async (req, res) => {
    try {
        const adminId = Number(req.params.adminId);
        const schoolId = Number(req.body.schoolId);
        const { fullName, email, password } = req.body;

        if (!Number.isInteger(adminId) || adminId <= 0) {
            return res.status(400).json({ success: false, message: 'Invalid school administrator ID.' });
        }
        if (!Number.isInteger(schoolId) || schoolId <= 0 ||
            typeof fullName !== 'string' || !fullName.trim() ||
            typeof email !== 'string' || !email.trim() ||
            (password !== undefined && password !== '' && (typeof password !== 'string' || password.length < 6))) {
            return res.status(400).json({ success: false, message: 'A school, full name, valid email and optional password of at least 6 characters are required.' });
        }

        const pool = await poolPromise;
        const schoolResult = await pool.request()
            .input('SchoolId', sql.Int, schoolId)
            .query('SELECT SchoolId FROM dbo.Schools WHERE SchoolId = @SchoolId AND IsActive = 1');
        if (schoolResult.recordset.length === 0) {
            return res.status(400).json({ success: false, message: 'Select an active school.' });
        }

        const passwordHash = password ? await bcrypt.hash(password, 10) : null;
        const result = await pool.request()
            .input('AdminId', sql.Int, adminId)
            .input('SchoolId', sql.Int, schoolId)
            .input('FullName', sql.NVarChar(300), fullName.trim())
            .input('Email', sql.NVarChar(300), email.trim())
            .input('PasswordHash', sql.NVarChar(255), passwordHash)
            .query(`
                UPDATE U
                SET SchoolId = @SchoolId,
                    FullName = @FullName,
                    Email = @Email,
                    PasswordHash = COALESCE(@PasswordHash, U.PasswordHash)
                FROM dbo.Users U
                WHERE U.UserId = @AdminId
                  AND EXISTS (
                      SELECT 1 FROM dbo.UserRoles UR
                      INNER JOIN dbo.Roles R ON R.RoleId = UR.RoleId
                      WHERE UR.UserId = U.UserId AND R.RoleName = 'SCHOOL_ADMIN'
                  );
                SELECT @@ROWCOUNT AS AffectedRows;
            `);

        if (result.recordset[0].AffectedRows === 0) {
            return res.status(404).json({ success: false, message: 'School administrator not found.' });
        }
        return res.status(200).json({ success: true, message: 'School administrator updated successfully.' });
    } catch (error) {
        console.error('Update School Admin Error:', error);
        if (error.number === 2601 || error.number === 2627) {
            return res.status(409).json({ success: false, message: 'Email is already registered.' });
        }
        return res.status(500).json({ success: false, message: 'Unable to update school administrator.' });
    }
};

const deactivateSchoolAdmin = async (req, res) => {
    try {
        const adminId = Number(req.params.adminId);
        if (!Number.isInteger(adminId) || adminId <= 0) return res.status(400).json({ success: false, message: 'Invalid school administrator ID.' });
        const pool = await poolPromise;
        const result = await pool.request()
            .input('AdminId', sql.Int, adminId)
            .query(`
                UPDATE dbo.Users
                SET IsActive = 0
                WHERE UserId = @AdminId AND IsActive = 1
                  AND EXISTS (
                      SELECT 1 FROM dbo.UserRoles UR
                      INNER JOIN dbo.Roles R ON R.RoleId = UR.RoleId
                      WHERE UR.UserId = Users.UserId AND R.RoleName = 'SCHOOL_ADMIN'
                  );
                SELECT @@ROWCOUNT AS AffectedRows;
            `);
        if (result.recordset[0].AffectedRows === 0) {
            return res.status(404).json({ success: false, message: 'School administrator not found.' });
        }
        return res.status(200).json({ success: true, message: 'School administrator removed successfully.' });
    } catch (error) {
        console.error('Deactivate School Admin Error:', error);
        return res.status(500).json({ success: false, message: 'Unable to remove school administrator.' });
    }
};

const activateSchoolAdmin = async (req, res) => {
    try {
        const adminId = Number(req.params.adminId);
        if (!Number.isInteger(adminId) || adminId <= 0) {
            return res.status(400).json({ success: false, message: 'Invalid school administrator ID.' });
        }
        const result = await (await poolPromise).request()
            .input('AdminId', sql.Int, adminId)
            .query(`
                UPDATE U
                SET IsActive = 1
                FROM dbo.Users U
                INNER JOIN dbo.Schools S ON S.SchoolId = U.SchoolId AND S.IsActive = 1
                WHERE U.UserId = @AdminId
                  AND U.IsActive = 0
                  AND EXISTS (
                      SELECT 1 FROM dbo.UserRoles UR
                      INNER JOIN dbo.Roles R ON R.RoleId = UR.RoleId
                      WHERE UR.UserId = U.UserId AND R.RoleName = 'SCHOOL_ADMIN'
                  );
                SELECT @@ROWCOUNT AS AffectedRows;
            `);
        if (result.recordset[0].AffectedRows === 0) {
            return res.status(404).json({ success: false, message: 'Inactive administrator not found or their school is inactive.' });
        }
        return res.status(200).json({ success: true, message: 'School administrator reactivated successfully.' });
    } catch (error) {
        console.error('Activate School Admin Error:', error);
        return res.status(500).json({ success: false, message: 'Unable to reactivate school administrator.' });
    }
};

module.exports = {
    createSchoolAdmin,
    getSchoolAdmins,
    updateSchoolAdmin,
    deactivateSchoolAdmin,
    activateSchoolAdmin
};