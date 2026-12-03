const mongoose = require('mongoose');
const { baseSchemaOptions } = require('./modelHelpers');

const policySchema = new mongoose.Schema(
  {
    policyNumber: {
      type: String,
      required: [true, 'policyNumber is required'],
      trim: true,
      unique: true
    },
    policyStartDate: {
      type: Date,
      required: [true, 'policyStartDate is required']
    },
    policyEndDate: {
      type: Date,
      required: [true, 'policyEndDate is required'],
      validate: {
        validator(value) {
          if (!value || !this.policyStartDate) {
            return true;
          }

          return value >= this.policyStartDate;
        },
        message: 'policyEndDate must be on or after policyStartDate'
      }
    },
    policyCategoryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'LOB',
      required: [true, 'policyCategoryId is required'],
      index: true
    },
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Carrier',
      required: [true, 'companyId is required'],
      index: true
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'userId is required'],
      index: true
    }
  },
  baseSchemaOptions
);

policySchema.index({ userId: 1, policyStartDate: -1 });
policySchema.index({ userId: 1, policyCategoryId: 1, companyId: 1 });

module.exports = mongoose.model('Policy', policySchema);
