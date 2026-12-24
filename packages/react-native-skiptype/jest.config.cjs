const [first, ...rest] = require('jest-expo/ios/jest-preset').transformIgnorePatterns;

/** @type {import('jest').Config} */
module.exports = {
  preset: 'jest-expo/ios',
  // The first test in a file also pays for compiling React Native.
  testTimeout: 30_000,
  roots: ['<rootDir>/test'],
  moduleNameMapper: {
    '^react-native-skiptype$': '<rootDir>/src/index.ts',
    '^react-native-skiptype/(.*)$': '<rootDir>/src/$1.ts',
  },
  // fast-check only ships ES modules.
  transformIgnorePatterns: [first.replace('(?!', '(?!(fast-check|pure-rand)/|'), ...rest],
  collectCoverageFrom: ['src/**/*.{ts,tsx}'],
  coverageThreshold: { global: { statements: 90, branches: 85, functions: 90, lines: 90 } },
};
