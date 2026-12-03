const Policy = require('../../models/policy.model');
const { mapAggregatedUser } = require('./policy.mapper');

function buildPolicyAggregationPipeline() {
  return [
    {
      $lookup: {
        from: 'users',
        localField: 'userId',
        foreignField: '_id',
        as: 'user'
      }
    },
    {
      $unwind: '$user'
    },
    {
      $lookup: {
        from: 'lobs',
        localField: 'policyCategoryId',
        foreignField: '_id',
        as: 'category'
      }
    },
    {
      $unwind: {
        path: '$category',
        preserveNullAndEmptyArrays: true
      }
    },
    {
      $lookup: {
        from: 'carriers',
        localField: 'companyId',
        foreignField: '_id',
        as: 'carrier'
      }
    },
    {
      $unwind: {
        path: '$carrier',
        preserveNullAndEmptyArrays: true
      }
    },
    {
      $group: {
        _id: '$user._id',
        firstName: { $first: '$user.firstName' },
        email: { $first: '$user.email' },
        userType: { $first: '$user.userType' },
        totalPolicies: { $sum: 1 },
        categories: { $addToSet: '$category.category_name' },
        carriers: { $addToSet: '$carrier.company_name' },
        policies: {
          $push: {
            policyId: '$_id',
            policyNumber: '$policyNumber',
            policyStartDate: '$policyStartDate',
            policyEndDate: '$policyEndDate',
            category: '$category.category_name',
            carrier: '$carrier.company_name'
          }
        }
      }
    },
    {
      $project: {
        _id: 0,
        userId: '$_id',
        firstName: 1,
        email: 1,
        userType: 1,
        totalPolicies: 1,
        categories: 1,
        carriers: 1,
        policies: 1
      }
    },
    {
      $sort: {
        totalPolicies: -1,
        firstName: 1
      }
    }
  ];
}

async function aggregatePoliciesByUser() {
  const rows = await Policy.aggregate(buildPolicyAggregationPipeline()).allowDiskUse(true);
  const users = rows.map(mapAggregatedUser);

  return {
    userCount: users.length,
    users
  };
}

module.exports = {
  aggregatePoliciesByUser,
  buildPolicyAggregationPipeline
};
