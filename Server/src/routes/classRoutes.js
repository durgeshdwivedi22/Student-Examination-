const express = require('express');

const router = express.Router();

const verifyToken = require('../middleware/authMiddleware');
const authorizeRole = require('../middleware/roleMiddleware');

const {
    createClass,
    getClasses,
    updateClass,
    deactivateClass,
    activateClass,
    deleteClass,
    saveClassConfiguration
} = require('../controllers/classController');
const { setClassStreams } = require('../controllers/streamController');
const {
    getAssignments,
    saveAssignments,
    removeAssignment
} = require('../controllers/classAssignmentController');
const {
    setClassSections,
    setClassSubjects,
    setClassStructureSubjects
} = require('../controllers/classAcademicMappingController');

// Only School Admin
router.post(
    '/create',
    verifyToken,
    authorizeRole('SCHOOL_ADMIN'),
    createClass
);

router.post(
    '/configuration',
    verifyToken,
    authorizeRole('SCHOOL_ADMIN'),
    saveClassConfiguration
);

router.put(
    '/:classId/configuration',
    verifyToken,
    authorizeRole('SCHOOL_ADMIN'),
    saveClassConfiguration
);

router.get(
    '/',
    verifyToken,
    authorizeRole('SCHOOL_ADMIN'),
    getClasses
);

router.get('/assignments', verifyToken, authorizeRole('SCHOOL_ADMIN'), getAssignments);
router.put('/assignments', verifyToken, authorizeRole('SCHOOL_ADMIN'), saveAssignments);
router.delete('/assignments', verifyToken, authorizeRole('SCHOOL_ADMIN'), removeAssignment);
router.put('/:classId', verifyToken, authorizeRole('SCHOOL_ADMIN'), updateClass);
router.patch('/:classId/deactivate', verifyToken, authorizeRole('SCHOOL_ADMIN'), deactivateClass);
router.patch('/:classId/activate', verifyToken, authorizeRole('SCHOOL_ADMIN'), activateClass);
router.delete('/:classId', verifyToken, authorizeRole('SCHOOL_ADMIN'), deleteClass);
router.put('/:classId/streams', verifyToken, authorizeRole('SCHOOL_ADMIN'), setClassStreams);
router.put('/:classId/sections', verifyToken, authorizeRole('SCHOOL_ADMIN'), setClassSections);
router.put('/:classId/subjects', verifyToken, authorizeRole('SCHOOL_ADMIN'), setClassSubjects);
router.put('/:classId/structure/subjects', verifyToken, authorizeRole('SCHOOL_ADMIN'), setClassStructureSubjects);

module.exports = router;