const express = require('express');
const {
  getScheduledMessageHandler,
  scheduleMessageHandler
} = require('./message.controller');

const router = express.Router();

router.post('/schedule', scheduleMessageHandler);
router.get('/scheduled/:id', getScheduledMessageHandler);

module.exports = router;
