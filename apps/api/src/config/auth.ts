export const accountRules = Object.freeze({
  nameMaxLength: 100,
  emailMaxLength: 254,
  passwordMinLength: 12,
  passwordMaxLength: 128,
});

export const registrationRateLimit = Object.freeze({
  windowMs: 15 * 60 * 1000,
  limit: 10,
});
