require('dotenv').config();

const { poolPromise } = require('./config/db');
const app = require('./app');

// Start Server
const PORT = process.env.PORT || 5000;

app.listen(PORT, async () => {
    console.log(`Server running on port ${PORT}`);

    try {
        await poolPromise;
        console.log("Database connection ready");
    } catch (error) {
        console.error("Database connection failed:", error.message);
    }
});