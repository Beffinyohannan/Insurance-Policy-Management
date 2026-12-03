const mongoose = require('mongoose');
const { baseSchemaOptions, createSourceKeyField } = require('./modelHelpers');

const lobSchema = new mongoose.Schema(
  {
    category_name: {
      type: String,
      required: [true, 'category_name is required'],
      trim: true
    },
    sourceKey: createSourceKeyField()
  },
  baseSchemaOptions
);

lobSchema.index({ category_name: 1 });

module.exports = mongoose.model('LOB', lobSchema);
