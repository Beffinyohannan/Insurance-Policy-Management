function toId(value) {
  if (!value) {
    return null;
  }

  return String(value._id || value);
}

function toIsoDate(value) {
  if (!value) {
    return null;
  }

  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function mapAgent(agent) {
  if (!agent || !agent._id) {
    return null;
  }

  return {
    id: toId(agent),
    agentName: agent.agentName || null
  };
}

function mapUserAccount(userAccount) {
  if (!userAccount || !userAccount._id) {
    return null;
  }

  return {
    id: toId(userAccount),
    accountName: userAccount.accountName || null
  };
}

function mapUser(user) {
  return {
    id: toId(user),
    firstName: user.firstName || null,
    dob: toIsoDate(user.dob),
    address: user.address || null,
    phone: user.phone || null,
    state: user.state || null,
    zipCode: user.zipCode || null,
    email: user.email || null,
    gender: user.gender || null,
    userType: user.userType || null,
    agent: mapAgent(user.agentId),
    userAccount: mapUserAccount(user.userAccountId)
  };
}

function mapCategory(category) {
  if (!category || !category._id) {
    return null;
  }

  return {
    id: toId(category),
    category_name: category.category_name || null
  };
}

function mapCarrier(carrier) {
  if (!carrier || !carrier._id) {
    return null;
  }

  return {
    id: toId(carrier),
    company_name: carrier.company_name || null
  };
}

function mapPolicy(policy) {
  return {
    id: toId(policy),
    policyNumber: policy.policyNumber,
    policyStartDate: toIsoDate(policy.policyStartDate),
    policyEndDate: toIsoDate(policy.policyEndDate),
    category: mapCategory(policy.policyCategoryId),
    carrier: mapCarrier(policy.companyId)
  };
}

function mapPolicySearchResult(user, policies) {
  return {
    user: mapUser(user),
    policyCount: policies.length,
    policies: policies.map(mapPolicy)
  };
}

function mapAggregatedPolicy(policy) {
  return {
    policyId: toId(policy.policyId),
    policyNumber: policy.policyNumber || null,
    policyStartDate: toIsoDate(policy.policyStartDate),
    policyEndDate: toIsoDate(policy.policyEndDate),
    category: policy.category || null,
    carrier: policy.carrier || null
  };
}

function mapAggregatedUser(user) {
  return {
    userId: toId(user.userId),
    firstName: user.firstName || null,
    email: user.email || null,
    userType: user.userType || null,
    totalPolicies: user.totalPolicies || 0,
    categories: (user.categories || []).filter(Boolean),
    carriers: (user.carriers || []).filter(Boolean),
    policies: (user.policies || []).map(mapAggregatedPolicy)
  };
}

module.exports = {
  mapAggregatedUser,
  mapPolicy,
  mapPolicySearchResult,
  mapUser
};
