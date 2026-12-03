const mongoose = require('mongoose');
const { baseSchemaOptions, createSourceKeyField } = require('./modelHelpers');

const agentSchema = new mongoose.Schema(
  {
    agentName: {
      type: String,
      required: [true, 'agentName is required'],
      trim: true
    },
    sourceKey: createSourceKeyField()
  },
  baseSchemaOptions
);

agentSchema.index({ agentName: 1 });

module.exports = mongoose.model('Agent', agentSchema);
