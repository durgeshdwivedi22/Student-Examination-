const express = require('express');
const router = express.Router();

const verifyToken = require('../middleware/authMiddleware');
const authorizeRole = require('../middleware/roleMiddleware');

const {
    createSection,
    updateSection,
    getSections,
    deactivateSection,
    activateSection
} = require('../controllers/sectionController');
const {
    getSectionMasters,
    createSectionMaster,
    updateSectionMaster,
    updateSectionMasterFromMapping,
    deactivateSectionMaster,
    activateSectionMaster
} = require('../controllers/academicMasterController');

// Create Section
router.post(
    '/create',
    verifyToken,
    authorizeRole('SCHOOL_ADMIN'),
    createSection
);

// Get All Sections
router.get(
    '/',
    verifyToken,
    authorizeRole('SCHOOL_ADMIN'),
    getSections
);

router.get('/masters', verifyToken, authorizeRole('SCHOOL_ADMIN'), getSectionMasters);
router.post('/masters', verifyToken, authorizeRole('SCHOOL_ADMIN'), createSectionMaster);
router.put('/masters/:masterId', verifyToken, authorizeRole('SCHOOL_ADMIN'), updateSectionMaster);
router.patch('/masters/:masterId/deactivate', verifyToken, authorizeRole('SCHOOL_ADMIN'), deactivateSectionMaster);
router.patch('/masters/:masterId/activate', verifyToken, authorizeRole('SCHOOL_ADMIN'), activateSectionMaster);
router.put('/:sectionId', verifyToken, authorizeRole('SCHOOL_ADMIN'), updateSectionMasterFromMapping);
router.patch('/:sectionId/deactivate', verifyToken, authorizeRole('SCHOOL_ADMIN'), deactivateSection);
router.patch('/:sectionId/activate', verifyToken, authorizeRole('SCHOOL_ADMIN'), activateSection);

module.exports = router;