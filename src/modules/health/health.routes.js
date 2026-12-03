const express = require('express');
const asyncHandler = require('../../middleware/asyncHandler');
const { getDatabaseStatus } = require('../../config/database');
const { sendSuccess, sendError } = require('../../utils/apiResponse');

const router = express.Router();

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const databaseStatus = getDatabaseStatus();
    const isHealthy = databaseStatus === 'connected';

    const data = {
      status: isHealthy ? 'healthy' : 'unhealthy',
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.floor(process.uptime()),
      environment: req.app.get('env'),
      database: databaseStatus
    };

    if (!isHealthy) {
      return sendError(res, {
        statusCode: 503,
        message: 'Service is unhealthy',
        code: 'DATABASE_UNAVAILABLE',
        data
      });
    }

    return sendSuccess(res, {
      message: 'Service is healthy',
      data
    });
  })
);

module.exports = router;
