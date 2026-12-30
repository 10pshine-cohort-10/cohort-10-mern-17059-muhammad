/** @type {import('jest').Config} */
module.exports = {
  testEnvironment: 'jsdom',
  roots: ['<rootDir>/src'],
  setupFilesAfterEnv: ['<rootDir>/src/test/setup.ts'],
  moduleNameMapper: {
    '^(\\.\\./)+config/env$': '<rootDir>/src/test/env-mock.ts',
    '\\.(css|less|scss|sass)$': '<rootDir>/src/test/style-mock.cjs',
  },
  clearMocks: true,
};
