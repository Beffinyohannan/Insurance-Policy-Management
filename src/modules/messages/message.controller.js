const asyncHandler = require('../../middleware/asyncHandler');
const { sendSuccess } = require('../../utils/apiResponse');
const {
  createScheduledMessage,
  getScheduledMessageById
} = require('./message.service');

const scheduleMessageHandler = asyncHandler(async (req, res) => {
  const schedule = await createScheduledMessage(req.body);

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Message scheduled successfully',
    data: schedule
  });
});

const getScheduledMessageHandler = asyncHandler(async (req, res) => {
  const schedule = await getScheduledMessageById(req.params.id);

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Scheduled message retrieved successfully',
    data: schedule
  });
});

module.exports = {
  getScheduledMessageHandler,
  scheduleMessageHandler
};
