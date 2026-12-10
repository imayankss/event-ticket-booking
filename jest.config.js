/** Backend tests run against a real Postgres database (TEST_DATABASE_URL). */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/server/tests'],
  setupFiles: ['<rootDir>/server/tests/env.ts'],
  collectCoverageFrom: ['server/src/**/*.ts'],
};
