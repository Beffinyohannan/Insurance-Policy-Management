const HEADER_ALIASES = Object.freeze({
  policyNumber: ['policyNumber', 'policy_number', 'policyNo', 'policy_no', 'policyId'],
  policyStartDate: [
    'policyStartDate',
    'policy_start_date',
    'startDate',
    'start_date',
    'policyStart',
    'policy_start'
  ],
  policyEndDate: [
    'policyEndDate',
    'policy_end_date',
    'endDate',
    'end_date',
    'policyEnd',
    'policy_end'
  ],
  userId: ['userId', 'user_id'],
  email: ['email', 'userEmail', 'user_email', 'username'],
  userSourceKey: ['userSourceKey', 'user_source_key', 'userKey', 'user_key'],
  firstName: ['firstName', 'first_name'],
  dob: ['dob', 'dateOfBirth', 'date_of_birth', 'birthDate', 'birth_date'],
  address: ['address'],
  phone: ['phone', 'phoneNumber', 'phone_number', 'mobile'],
  state: ['state'],
  zipCode: ['zipCode', 'zip_code', 'zip', 'postalCode', 'postal_code'],
  gender: ['gender'],
  userType: ['userType', 'user_type'],
  agentId: ['agentId', 'agent_id'],
  agentSourceKey: ['agentSourceKey', 'agent_source_key', 'agentKey', 'agent_key'],
  agentName: ['agentName', 'agent_name', 'agent'],
  userAccountId: ['userAccountId', 'user_account_id', 'accountId', 'account_id'],
  accountSourceKey: [
    'accountSourceKey',
    'account_source_key',
    'accountKey',
    'account_key'
  ],
  accountName: ['accountName', 'account_name', 'userAccount', 'user_account'],
  policyCategoryId: [
    'policyCategoryId',
    'policy_category_id',
    'categoryId',
    'category_id',
    'lobId',
    'lob_id'
  ],
  categorySourceKey: [
    'categorySourceKey',
    'category_source_key',
    'categoryKey',
    'category_key',
    'lobSourceKey',
    'lob_source_key'
  ],
  category_name: [
    'category_name',
    'categoryName',
    'category',
    'lob',
    'policyCategory',
    'policy_category'
  ],
  companyId: ['companyId', 'company_id', 'carrierId', 'carrier_id'],
  companySourceKey: [
    'companySourceKey',
    'company_source_key',
    'companyKey',
    'company_key',
    'carrierSourceKey',
    'carrier_source_key'
  ],
  company_name: [
    'company_name',
    'companyName',
    'company',
    'carrier',
    'carrierName',
    'carrier_name'
  ]
});

const REQUIRED_HEADER_GROUPS = Object.freeze([
  ['policyNumber'],
  ['policyStartDate'],
  ['policyEndDate'],
  ['userId', 'email', 'userSourceKey'],
  ['policyCategoryId', 'category_name'],
  ['companyId', 'company_name']
]);

function normalizeHeader(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

const HEADER_LOOKUP = Object.freeze(
  Object.entries(HEADER_ALIASES).reduce((lookup, [canonicalField, aliases]) => {
    for (const alias of aliases) {
      lookup[normalizeHeader(alias)] = canonicalField;
    }

    return lookup;
  }, {})
);

module.exports = {
  HEADER_ALIASES,
  HEADER_LOOKUP,
  REQUIRED_HEADER_GROUPS,
  normalizeHeader
};
