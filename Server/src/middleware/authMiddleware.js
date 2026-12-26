const jwt = require('jsonwebtoken');
const { sql, poolPromise } = require('../config/db');

const verifyToken = async (req, res, next) => {
    let decoded;
    try {
        const authHeader = req.headers.authorization;

        if (!authHeader || !authHeader.startsWith('Bearer ')) {
            return res.status(401).json({
                success: false,
                message: "Access denied. Token required."
            });
        }

        const token = authHeader.split(' ')[1];
        decoded = jwt.verify(token, process.env.JWT_SECRET);
    }
    catch (error) {
        return res.status(401).json({
            success: false,
            message: "Invalid or expired token"
        });
    }

    if (!decoded || typeof decoded !== 'object' || !Number.isInteger(decoded.userId) || !decoded.role) {
        return res.status(401).json({
            success: false,
            message: "Invalid or expired token"
        });
    }

    try {
        const pool = await poolPromise;
        const account = await pool.request()
            .input('UserId', sql.Int, decoded.userId)
            .query(`
                SELECT U.IsActive, U.SchoolId, R.RoleName, S.IsActive AS SchoolIsActive
                FROM dbo.Users U
                LEFT JOIN dbo.UserRoles UR ON UR.UserId = U.UserId
                LEFT JOIN dbo.Roles R ON R.RoleId = UR.RoleId
                LEFT JOIN dbo.Schools S ON S.SchoolId = U.SchoolId
                WHERE U.UserId = @UserId
            `);

        const currentAccount = account.recordset.find((row) =>
            row.IsActive &&
            row.RoleName === decoded.role &&
            (row.RoleName === 'SUPER_ADMIN' || row.SchoolIsActive) &&
            (row.SchoolId ?? null) === (decoded.schoolId ?? null)
        );

        if (!currentAccount) {
            return res.status(401).json({
                success: false,
                message: "Account is inactive or its permissions have changed."
            });
        }

        req.user = decoded;
        return next();
    } catch (error) {
        console.error('Authentication account check failed:', error);
        return res.status(503).json({
            success: false,
            message: "Unable to verify account status."
        });
    }

};

module.exports = verifyToken;