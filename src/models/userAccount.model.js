const mongoose = require('mongoose');
const { baseSchemaOptions, createSourceKeyField } = require('./modelHelpers');

const userAccountSchema = new mongoose.Schema(
  {
    accountName: {
      type: String,
      required: [true, 'accountName is required'],
      trim: true
    },
    sourceKey: createSourceKeyField()
  },
  baseSchemaOptions
);

userAccountSchema.index({ accountName: 1 });

module.exports = mongoose.model('UserAccount', userAccountSchema);
