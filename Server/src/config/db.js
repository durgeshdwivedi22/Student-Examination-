const sql = require('mssql');
require('dotenv').config();

const server = process.env.DB_INSTANCE
    ? `${process.env.DB_SERVER || 'localhost'}\\${process.env.DB_INSTANCE}`
    : (process.env.DB_SERVER || 'localhost');

const config = {
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    server,
    database: process.env.DB_DATABASE,

    options: {
        encrypt: false,
        trustServerCertificate: true,
        
    },

    connectionTimeout: 30000,

    pool: {
        max: 10,
        min: 0,
        idleTimeoutMillis: 30000
    }
};

const poolPromise = new sql.ConnectionPool(config)
    .connect()
    .then(pool => {
        console.log("SQL Server Connected Successfully!");
        return pool;
    })
    .catch(error => {
        console.error("Database Connection Error:", error.message);
        throw error;
    });

module.exports = { sql, poolPromise };