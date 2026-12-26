const { sql, poolPromise } = require('../config/db');

const createSchool = async (req, res) => {

    try {

        const {
            schoolName,
            schoolCode,
            email,
            phone,
            address,
            affiliationNumber
        } = req.body;

        // 1. Validate required fields

        if (typeof schoolName !== 'string' || !schoolName.trim() || typeof schoolCode !== 'string' || !schoolCode.trim()) {

            return res.status(400).json({
                success: false,
                message: "School name and school code are required"
            });

        }

        const pool = await poolPromise;

        // 2. Check duplicate school code

        const existingSchool = await pool.request()
            .input('SchoolCode', sql.NVarChar(50), schoolCode.trim())
            .query(`
                SELECT SchoolId
                FROM Schools
                WHERE SchoolCode = @SchoolCode
            `);

        if (existingSchool.recordset.length > 0) {

            return res.status(409).json({
                success: false,
                message: "School code already exists"
            });

        }

        // 3. Insert school

        const result = await pool.request()

            .input('SchoolName', sql.NVarChar(200), schoolName.trim())
            .input('SchoolCode', sql.NVarChar(50), schoolCode.trim())
            .input('Email', sql.NVarChar(150), email?.trim() || null)
            .input('Phone', sql.NVarChar(15), phone?.trim() || null)
            .input('Address', sql.NVarChar(300), address?.trim() || null)
            .input('AffiliationNumber', sql.NVarChar(100), affiliationNumber?.trim() || null)

            .query(`
                INSERT INTO Schools
                (
                    SchoolName,
                    SchoolCode,
                    Email,
                    Phone,
                    Address,
                    AffiliationNumber
                )
                OUTPUT INSERTED.*
                VALUES
                (
                    @SchoolName,
                    @SchoolCode,
                    @Email,
                    @Phone,
                    @Address,
                    @AffiliationNumber
                )
            `);

        return res.status(201).json({

            success: true,
            message: "School created successfully",
            school: result.recordset[0]

        });

    }
    catch (error) {

        console.error("Create School Error:", error);

        if (error.number === 2601 || error.number === 2627) {
            return res.status(409).json({ success: false, message: 'School code already exists.' });
        }

        return res.status(500).json({
            success: false,
            message: "Internal Server Error"
        });

    }

};
const getSchools = async (req, res) => {

    try {

        const pool = await poolPromise;

        const result = await pool.request().query(`
            SELECT
                SchoolId,
                SchoolName,
                SchoolCode,
                Email,
                Phone,
                Address,
                AffiliationNumber,
                IsActive,
                CreatedAt
            FROM Schools
            ORDER BY CreatedAt DESC
        `);

        return res.status(200).json({
            success: true,
            schools: result.recordset
        });

    }
    catch (error) {

        console.error("Get Schools Error:", error);

        return res.status(500).json({
            success: false,
            message: "Unable to fetch schools"
        });

    }

};

const getSchoolById = async (req, res) => {
    try {
        const schoolId = parseInt(req.params.schoolId);
        if (!schoolId) return res.status(400).json({ success: false, message: 'Invalid school ID.' });

        const pool = await poolPromise;
        const result = await pool.request()
            .input('SchoolId', sql.Int, schoolId)
            .query('SELECT * FROM dbo.Schools WHERE SchoolId = @SchoolId');

        if (result.recordset.length === 0) {
            return res.status(404).json({ success: false, message: 'School not found.' });
        }

        return res.status(200).json({ success: true, school: result.recordset[0] });
    } catch (error) {
        console.error('Get School Error:', error);
        return res.status(500).json({ success: false, message: 'Unable to fetch school.' });
    }
};

const updateSchool = async (req, res) => {
    try {
        const schoolId = Number(req.params.schoolId);
        const { schoolName, schoolCode, email, phone, address, affiliationNumber } = req.body;
        if (!Number.isInteger(schoolId) || schoolId <= 0) return res.status(400).json({ success: false, message: 'Invalid school ID.' });
        if (typeof schoolName !== 'string' || !schoolName.trim() || typeof schoolCode !== 'string' || !schoolCode.trim()) {
            return res.status(400).json({ success: false, message: 'School name and school code are required.' });
        }

        const pool = await poolPromise;
        const result = await pool.request()
            .input('SchoolId', sql.Int, schoolId)
            .input('SchoolName', sql.NVarChar(200), schoolName.trim())
            .input('SchoolCode', sql.NVarChar(50), schoolCode.trim())
            .input('Email', sql.NVarChar(150), email?.trim() || null)
            .input('Phone', sql.NVarChar(15), phone?.trim() || null)
            .input('Address', sql.NVarChar(300), address?.trim() || null)
            .input('AffiliationNumber', sql.NVarChar(100), affiliationNumber?.trim() || null)
            .query(`
                UPDATE dbo.Schools
                SET SchoolName = @SchoolName,
                    SchoolCode = @SchoolCode,
                    Email = @Email,
                    Phone = @Phone,
                    Address = @Address,
                    AffiliationNumber = @AffiliationNumber
                WHERE SchoolId = @SchoolId;
                SELECT * FROM dbo.Schools WHERE SchoolId = @SchoolId;
            `);

        if (result.recordset.length === 0) {
            return res.status(404).json({ success: false, message: 'School not found.' });
        }

        return res.status(200).json({ success: true, message: 'School updated successfully.', school: result.recordset[0] });
    } catch (error) {
        console.error('Update School Error:', error);
        if (error.number === 2601 || error.number === 2627) {
            return res.status(409).json({ success: false, message: 'School code already exists.' });
        }
        return res.status(500).json({ success: false, message: 'Unable to update school.' });
    }
};

const deactivateSchool = async (req, res) => {
    try {
        const schoolId = Number(req.params.schoolId);
        if (!Number.isInteger(schoolId) || schoolId <= 0) return res.status(400).json({ success: false, message: 'Invalid school ID.' });

        const pool = await poolPromise;
        const result = await pool.request()
            .input('SchoolId', sql.Int, schoolId)
            .query('UPDATE dbo.Schools SET IsActive = 0 WHERE SchoolId = @SchoolId AND IsActive = 1; SELECT @@ROWCOUNT AS AffectedRows');

        if (result.recordset[0].AffectedRows === 0) {
            return res.status(404).json({ success: false, message: 'School not found.' });
        }

        return res.status(200).json({ success: true, message: 'School deactivated successfully.' });
    } catch (error) {
        console.error('Deactivate School Error:', error);
        return res.status(500).json({ success: false, message: 'Unable to deactivate school.' });
    }
};

const activateSchool = async (req, res) => {
    try {
        const schoolId = Number(req.params.schoolId);
        if (!Number.isInteger(schoolId) || schoolId <= 0) {
            return res.status(400).json({ success: false, message: 'Invalid school ID.' });
        }

        const result = await (await poolPromise).request()
            .input('SchoolId', sql.Int, schoolId)
            .query(`
                UPDATE dbo.Schools
                SET IsActive = 1
                WHERE SchoolId = @SchoolId AND IsActive = 0;
                SELECT @@ROWCOUNT AS AffectedRows;
            `);

        if (result.recordset[0].AffectedRows === 0) {
            return res.status(404).json({ success: false, message: 'Inactive school not found.' });
        }

        return res.status(200).json({ success: true, message: 'School reactivated successfully.' });
    } catch (error) {
        console.error('Activate School Error:', error);
        return res.status(500).json({ success: false, message: 'Unable to reactivate school.' });
    }
};

module.exports = {
    createSchool,
    getSchools,
    getSchoolById,
    updateSchool,
    deactivateSchool,
    activateSchool
};