const express = require('express');
const router = express.Router();
const verifyToken = require('../middleware/authMiddleware');
const authorizeRole = require('../middleware/roleMiddleware');
const {
    createStream,
    getStreams,
    updateStream,
    deactivateStream,
    activateStream,
    setClassStreams
} = require('../controllers/streamController');

router.post('/create', verifyToken, authorizeRole('SCHOOL_ADMIN'), createStream);
router.get('/', verifyToken, authorizeRole('SCHOOL_ADMIN'), getStreams);
router.put('/:streamId', verifyToken, authorizeRole('SCHOOL_ADMIN'), updateStream);
router.patch('/:streamId/deactivate', verifyToken, authorizeRole('SCHOOL_ADMIN'), deactivateStream);
router.patch('/:streamId/activate', verifyToken, authorizeRole('SCHOOL_ADMIN'), activateStream);
router.put('/class/:classId', verifyToken, authorizeRole('SCHOOL_ADMIN'), setClassStreams);

module.exports = router;
