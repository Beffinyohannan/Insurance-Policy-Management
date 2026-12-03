function emptyStringToUndefined(value) {
  if (typeof value === 'string' && value.trim() === '') {
    return undefined;
  }

  return value;
}

function createSourceKeyField() {
  return {
    type: String,
    trim: true,
    set: emptyStringToUndefined,
    unique: true,
    sparse: true
  };
}

const baseSchemaOptions = Object.freeze({
  timestamps: true,
  versionKey: false
});

module.exports = {
  baseSchemaOptions,
  createSourceKeyField,
  emptyStringToUndefined
};
