const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const { sql, poolPromise } = require('../config/db');

const login = async (req, res) => {

    try {

        const { email, password } = req.body;
        const normalizedEmail = typeof email === 'string' ? email.trim() : '';
        const submittedPassword = typeof password === 'string' ? password : '';

        // 1. Validate input

        if (!normalizedEmail || !submittedPassword) {

            return res.status(400).json({
                success: false,
                message: "Email and password are required"
            });

        }

        // 2. Database connection

        const pool = await poolPromise;

        // 3. Find user with assigned role

        const result = await pool.request()
            .input('Email', sql.NVarChar(300), normalizedEmail)
            .query(`
                SELECT
                    U.UserId,
                    U.SchoolId,
                    U.FullName,
                    U.Email,
                    U.PasswordHash,
                    U.IsActive,
                    R.RoleName

                FROM Users U

                INNER JOIN UserRoles UR
                    ON U.UserId = UR.UserId

                INNER JOIN Roles R
                    ON UR.RoleId = R.RoleId

                WHERE U.Email = @Email
            `);

        // 4. Check user exists

        if (result.recordset.length === 0) {

            return res.status(401).json({
                success: false,
                message: "Invalid email or password"
            });

        }

        const user = result.recordset[0];

        // 5. Check account status

        if (!user.IsActive) {

            return res.status(403).json({
                success: false,
                message: "Your account is inactive"
            });

        }

        // 6. Verify password

        if (typeof user.PasswordHash !== 'string' || !user.PasswordHash) {
            return res.status(401).json({
                success: false,
                message: "Invalid email or password"
            });
        }

        const isPasswordValid = await bcrypt.compare(
            submittedPassword,
            user.PasswordHash
        );

        if (!isPasswordValid) {

            return res.status(401).json({
                success: false,
                message: "Invalid email or password"
            });

        }

        // 7. Generate JWT token

        const token = jwt.sign(

            {
                userId: user.UserId,
                email: user.Email,
                role: user.RoleName,
                schoolId: user.SchoolId

            },

            process.env.JWT_SECRET,

            {
                expiresIn: process.env.JWT_EXPIRES_IN || '1d'
            }

        );

        // 8. Send response

        return res.status(200).json({

            success: true,

            message: "Login successful",

            token: token,

            user: {

                userId: user.UserId,
                name: user.FullName,
                email: user.Email,
                role: user.RoleName,
                schoolId: user.SchoolId

            }

        });

    }

    catch (error) {

        console.error("Login Error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal Server Error"
        });

    }

};

module.exports = {
    login
};