const express = require('express');
const {
  aggregatePoliciesHandler,
  searchPoliciesHandler
} = require('./policy.controller');

const router = express.Router();

router.get('/search', searchPoliciesHandler);
router.get('/aggregate', aggregatePoliciesHandler);

module.exports = router;
