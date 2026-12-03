const express = require('express');
const { uploadPolicyFile } = require('../../middleware/upload.middleware');
const { importPoliciesHandler } = require('./import.controller');

const router = express.Router();

router.post('/policies', uploadPolicyFile, importPoliciesHandler);

module.exports = router;
