const asyncHandler = require('../../middleware/asyncHandler');
const { sendSuccess } = require('../../utils/apiResponse');
const { searchPoliciesByUserEmail } = require('./policy.service');
const { aggregatePoliciesByUser } = require('./policy.aggregation');

const searchPoliciesHandler = asyncHandler(async (req, res) => {
  const result = await searchPoliciesByUserEmail(req.query);

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Policies retrieved successfully',
    data: result
  });
});

const aggregatePoliciesHandler = asyncHandler(async (req, res) => {
  const result = await aggregatePoliciesByUser();

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Policies aggregated by user successfully',
    data: result
  });
});

module.exports = {
  aggregatePoliciesHandler,
  searchPoliciesHandler
};
