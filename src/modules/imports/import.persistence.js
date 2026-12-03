const Agent = require('../../models/agent.model');
const User = require('../../models/user.model');
const UserAccount = require('../../models/userAccount.model');
const LOB = require('../../models/lob.model');
const Carrier = require('../../models/carrier.model');
const Policy = require('../../models/policy.model');

function compactFields(fields) {
  return Object.fromEntries(
    Object.entries(fields).filter(([, value]) => value !== undefined && value !== '')
  );
}

function addUpsert(upserts, key, filter, fields) {
  const cleanedFields = compactFields(fields);
  const existing = upserts.get(key);

  if (existing) {
    Object.assign(existing.fields, cleanedFields);
    return;
  }

  upserts.set(key, {
    filter,
    fields: cleanedFields
  });
}

function toBulkOperations(upserts) {
  return Array.from(upserts.values()).map(({ filter, fields }) => ({
    updateOne: {
      filter,
      update: { $set: fields },
      upsert: true
    }
  }));
}

function getWriteErrors(result) {
  if (!result || typeof result.hasWriteErrors !== 'function' || !result.hasWriteErrors()) {
    return [];
  }

  return result.getWriteErrors();
}

function assertBulkWriteSucceeded(result, label) {
  const writeErrors = getWriteErrors(result);

  if (writeErrors.length === 0) {
    return;
  }

  const message = writeErrors
    .map((writeError) => {
      const detail = writeError.err || writeError;
      return detail.errmsg || detail.message || 'Unknown bulk write error';
    })
    .join('; ');

  const error = new Error(`${label} bulk write failed: ${message}`);
  error.code = 'BULK_WRITE_FAILED';
  throw error;
}

function buildAgentOperations(records) {
  const upserts = new Map();

  for (const record of records) {
    const agent = record.agent;

    if (!agent || agent.id || !agent.sourceKey || !agent.agentName) {
      continue;
    }

    addUpsert(
      upserts,
      agent.sourceKey,
      { sourceKey: agent.sourceKey },
      { agentName: agent.agentName }
    );
  }

  return toBulkOperations(upserts);
}

function buildUserAccountOperations(records) {
  const upserts = new Map();

  for (const record of records) {
    const userAccount = record.userAccount;

    if (!userAccount || userAccount.id || !userAccount.sourceKey || !userAccount.accountName) {
      continue;
    }

    addUpsert(
      upserts,
      userAccount.sourceKey,
      { sourceKey: userAccount.sourceKey },
      { accountName: userAccount.accountName }
    );
  }

  return toBulkOperations(upserts);
}

function buildLobOperations(records) {
  const upserts = new Map();

  for (const record of records) {
    const lob = record.lob;

    if (!lob || lob.id || !lob.sourceKey || !lob.category_name) {
      continue;
    }

    addUpsert(
      upserts,
      lob.sourceKey,
      { sourceKey: lob.sourceKey },
      { category_name: lob.category_name }
    );
  }

  return toBulkOperations(upserts);
}

function buildCarrierOperations(records) {
  const upserts = new Map();

  for (const record of records) {
    const carrier = record.carrier;

    if (!carrier || carrier.id || !carrier.sourceKey || !carrier.company_name) {
      continue;
    }

    addUpsert(
      upserts,
      carrier.sourceKey,
      { sourceKey: carrier.sourceKey },
      { company_name: carrier.company_name }
    );
  }

  return toBulkOperations(upserts);
}

async function fetchSourceKeyMap(model, sourceKeys) {
  if (sourceKeys.length === 0) {
    return new Map();
  }

  const documents = await model
    .find({ sourceKey: { $in: sourceKeys } })
    .select('_id sourceKey')
    .lean();

  return new Map(documents.map((document) => [document.sourceKey, document._id]));
}

function resolveAgentId(record, agentMap) {
  if (record.agent?.id) {
    return record.agent.id;
  }

  if (record.agent?.sourceKey) {
    return agentMap.get(record.agent.sourceKey);
  }

  return undefined;
}

function resolveUserAccountId(record, accountMap) {
  if (record.userAccount?.id) {
    return record.userAccount.id;
  }

  if (record.userAccount?.sourceKey) {
    return accountMap.get(record.userAccount.sourceKey);
  }

  return undefined;
}

function buildUserOperations(records, agentMap, accountMap) {
  const upserts = new Map();
  const emails = new Set();
  const sourceKeys = new Set();

  for (const record of records) {
    const user = record.user;

    if (!user || user.id || (!user.email && !user.sourceKey)) {
      continue;
    }

    if (user.email) {
      emails.add(user.email);
    }

    if (user.sourceKey) {
      sourceKeys.add(user.sourceKey);
    }

    const filter = user.email ? { email: user.email } : { sourceKey: user.sourceKey };
    const key = user.email ? `email:${user.email}` : `sourceKey:${user.sourceKey}`;
    const fields = {
      email: user.email,
      sourceKey: user.sourceKey,
      firstName: user.firstName,
      dob: user.dob,
      address: user.address,
      phone: user.phone,
      state: user.state,
      zipCode: user.zipCode,
      gender: user.gender,
      userType: user.userType,
      agentId: resolveAgentId(record, agentMap),
      userAccountId: resolveUserAccountId(record, accountMap)
    };

    addUpsert(upserts, key, filter, fields);
  }

  return {
    operations: toBulkOperations(upserts),
    emails: Array.from(emails),
    sourceKeys: Array.from(sourceKeys)
  };
}

async function fetchUserMaps(emails, sourceKeys) {
  const conditions = [];

  if (emails.length > 0) {
    conditions.push({ email: { $in: emails } });
  }

  if (sourceKeys.length > 0) {
    conditions.push({ sourceKey: { $in: sourceKeys } });
  }

  if (conditions.length === 0) {
    return {
      byEmail: new Map(),
      bySourceKey: new Map()
    };
  }

  const query = conditions.length === 1 ? conditions[0] : { $or: conditions };
  const documents = await User.find(query).select('_id email sourceKey').lean();
  const byEmail = new Map();
  const bySourceKey = new Map();

  for (const document of documents) {
    if (document.email) {
      byEmail.set(document.email, document._id);
    }

    if (document.sourceKey) {
      bySourceKey.set(document.sourceKey, document._id);
    }
  }

  return {
    byEmail,
    bySourceKey
  };
}

function resolveUserId(record, userMaps) {
  if (record.user?.id) {
    return record.user.id;
  }

  if (record.user?.email) {
    return userMaps.byEmail.get(record.user.email);
  }

  if (record.user?.sourceKey) {
    return userMaps.bySourceKey.get(record.user.sourceKey);
  }

  return undefined;
}

function resolveLobId(record, lobMap) {
  if (record.lob?.id) {
    return record.lob.id;
  }

  if (record.lob?.sourceKey) {
    return lobMap.get(record.lob.sourceKey);
  }

  return undefined;
}

function resolveCarrierId(record, carrierMap) {
  if (record.carrier?.id) {
    return record.carrier.id;
  }

  if (record.carrier?.sourceKey) {
    return carrierMap.get(record.carrier.sourceKey);
  }

  return undefined;
}

function buildPolicyEntries(records, userMaps, lobMap, carrierMap) {
  const entries = [];
  const failures = [];

  for (const record of records) {
    const userId = resolveUserId(record, userMaps);
    const policyCategoryId = resolveLobId(record, lobMap);
    const companyId = resolveCarrierId(record, carrierMap);
    const unresolvedFields = [];

    if (!userId) {
      unresolvedFields.push('userId');
    }

    if (!policyCategoryId) {
      unresolvedFields.push('policyCategoryId');
    }

    if (!companyId) {
      unresolvedFields.push('companyId');
    }

    if (unresolvedFields.length > 0) {
      failures.push({
        rowNumber: record.rowNumber,
        code: 'UNRESOLVED_POLICY_REFERENCE',
        message: 'Policy references could not be resolved',
        details: unresolvedFields.map((field) => ({
          field,
          message: `${field} could not be resolved`,
          code: 'UNRESOLVED_REFERENCE'
        }))
      });
      continue;
    }

    entries.push({
      record,
      operation: {
        updateOne: {
          filter: { policyNumber: record.policyNumber },
          update: {
            $set: {
              policyNumber: record.policyNumber,
              policyStartDate: record.policyStartDate,
              policyEndDate: record.policyEndDate,
              policyCategoryId,
              companyId,
              userId
            }
          },
          upsert: true
        }
      }
    });
  }

  return {
    entries,
    failures
  };
}

function buildPolicyWriteFailure(record, writeError) {
  const errorDetail = writeError.err || writeError;

  return {
    rowNumber: record.rowNumber,
    code: 'POLICY_DATABASE_WRITE_FAILED',
    message: 'Policy could not be written to the database',
    details: [
      {
        field: 'policyNumber',
        message: errorDetail.errmsg || errorDetail.message || 'Unknown database error',
        code: String(errorDetail.code || 'DB_WRITE_ERROR')
      }
    ]
  };
}

async function persistPolicyBatch(records) {
  if (records.length === 0) {
    return {
      successCount: 0,
      insertedPolicies: 0,
      updatedPolicies: 0,
      failures: []
    };
  }

  const agentOperations = buildAgentOperations(records);
  const accountOperations = buildUserAccountOperations(records);
  const lobOperations = buildLobOperations(records);
  const carrierOperations = buildCarrierOperations(records);

  const [agentResult, accountResult, lobResult, carrierResult] = await Promise.all([
    agentOperations.length > 0
      ? Agent.bulkWrite(agentOperations, { ordered: false })
      : null,
    accountOperations.length > 0
      ? UserAccount.bulkWrite(accountOperations, { ordered: false })
      : null,
    lobOperations.length > 0 ? LOB.bulkWrite(lobOperations, { ordered: false }) : null,
    carrierOperations.length > 0
      ? Carrier.bulkWrite(carrierOperations, { ordered: false })
      : null
  ]);

  assertBulkWriteSucceeded(agentResult, 'Agent');
  assertBulkWriteSucceeded(accountResult, 'UserAccount');
  assertBulkWriteSucceeded(lobResult, 'LOB');
  assertBulkWriteSucceeded(carrierResult, 'Carrier');

  const agentSourceKeys = Array.from(
    new Set(records.map((record) => record.agent?.sourceKey).filter(Boolean))
  );
  const accountSourceKeys = Array.from(
    new Set(records.map((record) => record.userAccount?.sourceKey).filter(Boolean))
  );
  const lobSourceKeys = Array.from(
    new Set(records.map((record) => record.lob?.sourceKey).filter(Boolean))
  );
  const carrierSourceKeys = Array.from(
    new Set(records.map((record) => record.carrier?.sourceKey).filter(Boolean))
  );

  const [agentMap, accountMap, lobMap, carrierMap] = await Promise.all([
    fetchSourceKeyMap(Agent, agentSourceKeys),
    fetchSourceKeyMap(UserAccount, accountSourceKeys),
    fetchSourceKeyMap(LOB, lobSourceKeys),
    fetchSourceKeyMap(Carrier, carrierSourceKeys)
  ]);

  const userOperations = buildUserOperations(records, agentMap, accountMap);
  const userResult =
    userOperations.operations.length > 0
      ? await User.bulkWrite(userOperations.operations, { ordered: false })
      : null;

  assertBulkWriteSucceeded(userResult, 'User');

  const userMaps = await fetchUserMaps(userOperations.emails, userOperations.sourceKeys);
  const { entries, failures } = buildPolicyEntries(records, userMaps, lobMap, carrierMap);

  if (entries.length === 0) {
    return {
      successCount: 0,
      insertedPolicies: 0,
      updatedPolicies: 0,
      failures
    };
  }

  const result = await Policy.bulkWrite(
    entries.map((entry) => entry.operation),
    { ordered: false }
  );
  const writeErrors = getWriteErrors(result);
  const failedIndexes = new Set(writeErrors.map((writeError) => writeError.index));

  for (const [index, entry] of entries.entries()) {
    if (failedIndexes.has(index)) {
      const writeError = writeErrors.find((item) => item.index === index);
      failures.push(buildPolicyWriteFailure(entry.record, writeError));
    }
  }

  return {
    successCount: entries.length - writeErrors.length,
    insertedPolicies: result.upsertedCount || 0,
    updatedPolicies: result.modifiedCount || 0,
    failures
  };
}

module.exports = {
  persistPolicyBatch
};
