const express = require('express');
const router = express.Router();

const verifyToken = require('../middleware/authMiddleware');
const authorizeRole = require('../middleware/roleMiddleware');

const {
    createSubject,
    getSubjects,
    updateSubject,
    deactivateSubject,
    activateSubject
} = require('../controllers/subjectController');
const {
    getSubjectMasters,
    createSubjectMaster,
    updateSubjectMaster,
    updateSubjectMasterFromMapping,
    deactivateSubjectMaster,
    activateSubjectMaster
} = require('../controllers/academicMasterController');

router.post(
    '/create',
    verifyToken,
    authorizeRole('SCHOOL_ADMIN'),
    createSubject
);

router.get(
    '/',
    verifyToken,
    authorizeRole('SCHOOL_ADMIN'),
    getSubjects
);

router.get('/masters', verifyToken, authorizeRole('SCHOOL_ADMIN'), getSubjectMasters);
router.post('/masters', verifyToken, authorizeRole('SCHOOL_ADMIN'), createSubjectMaster);
router.put('/masters/:masterId', verifyToken, authorizeRole('SCHOOL_ADMIN'), updateSubjectMaster);
router.patch('/masters/:masterId/deactivate', verifyToken, authorizeRole('SCHOOL_ADMIN'), deactivateSubjectMaster);
router.patch('/masters/:masterId/activate', verifyToken, authorizeRole('SCHOOL_ADMIN'), activateSubjectMaster);
router.put('/:subjectId', verifyToken, authorizeRole('SCHOOL_ADMIN'), updateSubjectMasterFromMapping);
router.patch('/:subjectId/deactivate', verifyToken, authorizeRole('SCHOOL_ADMIN'), deactivateSubject);
router.patch('/:subjectId/activate', verifyToken, authorizeRole('SCHOOL_ADMIN'), activateSubject);

module.exports = router;