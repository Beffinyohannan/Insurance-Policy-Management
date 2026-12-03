const mongoose = require('mongoose');
const {
  baseSchemaOptions,
  createSourceKeyField,
  emptyStringToUndefined
} = require('./modelHelpers');

const userSchema = new mongoose.Schema(
  {
    firstName: {
      type: String,
      required: [true, 'firstName is required'],
      trim: true,
      set: emptyStringToUndefined
    },
    dob: {
      type: Date,
      set: emptyStringToUndefined
    },
    address: {
      type: String,
      trim: true,
      set: emptyStringToUndefined
    },
    phone: {
      type: String,
      trim: true,
      set: emptyStringToUndefined
    },
    state: {
      type: String,
      trim: true,
      set: emptyStringToUndefined
    },
    zipCode: {
      type: String,
      trim: true,
      set: emptyStringToUndefined
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
      set: emptyStringToUndefined,
      unique: true,
      sparse: true
    },
    gender: {
      type: String,
      trim: true,
      set: emptyStringToUndefined
    },
    userType: {
      type: String,
      trim: true,
      set: emptyStringToUndefined
    },
    agentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Agent',
      index: true
    },
    userAccountId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'UserAccount',
      index: true
    },
    sourceKey: createSourceKeyField()
  },
  baseSchemaOptions
);

userSchema.index({ firstName: 1 });

module.exports = mongoose.model('User', userSchema);
