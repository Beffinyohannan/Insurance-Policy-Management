const fs = require('fs/promises');
const asyncHandler = require('../../middleware/asyncHandler');
const { sendSuccess, sendError } = require('../../utils/apiResponse');
const { importPolicies } = require('./import.service');

const importPoliciesHandler = asyncHandler(async (req, res) => {
  if (!req.file) {
    return sendError(res, {
      statusCode: 400,
      message: 'A file upload is required in the "file" field',
      code: 'FILE_REQUIRED'
    });
  }

  try {
    const report = await importPolicies(req.file);

    return sendSuccess(res, {
      statusCode: 200,
      message: 'Policy import completed',
      data: report
    });
  } finally {
    await fs.unlink(req.file.path).catch(() => {});
  }
});

module.exports = {
  importPoliciesHandler
};
