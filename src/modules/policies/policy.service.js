const User = require('../../models/user.model');
const Policy = require('../../models/policy.model');
const { validatePolicySearchQuery } = require('./policy.validation');
const { mapPolicySearchResult } = require('./policy.mapper');

function createUserNotFoundError(email) {
  const error = new Error('User not found');
  error.statusCode = 404;
  error.code = 'USER_NOT_FOUND';
  error.errors = [
    {
      field: 'username',
      message: `No user found for ${email}`,
      code: 'NOT_FOUND'
    }
  ];
  return error;
}

async function searchPoliciesByUserEmail(query) {
  const email = validatePolicySearchQuery(query);

  const user = await User.findOne({ email })
    .populate({ path: 'agentId', select: 'agentName' })
    .populate({ path: 'userAccountId', select: 'accountName' })
    .lean();

  if (!user) {
    throw createUserNotFoundError(email);
  }

  const policies = await Policy.find({ userId: user._id })
    .populate({ path: 'policyCategoryId', select: 'category_name' })
    .populate({ path: 'companyId', select: 'company_name' })
    .sort({ policyStartDate: -1, policyNumber: 1 })
    .lean();

  return mapPolicySearchResult(user, policies);
}

module.exports = {
  searchPoliciesByUserEmail
};
