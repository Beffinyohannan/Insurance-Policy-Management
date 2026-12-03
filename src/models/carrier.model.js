const mongoose = require('mongoose');
const { baseSchemaOptions, createSourceKeyField } = require('./modelHelpers');

const carrierSchema = new mongoose.Schema(
  {
    company_name: {
      type: String,
      required: [true, 'company_name is required'],
      trim: true
    },
    sourceKey: createSourceKeyField()
  },
  baseSchemaOptions
);

carrierSchema.index({ company_name: 1 });

module.exports = mongoose.model('Carrier', carrierSchema);
