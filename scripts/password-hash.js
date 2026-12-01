'use strict';

const { readFileSync } = require('node:fs');
const { passwordHash } = require('../password');

try {
  console.log(passwordHash(readFileSync(0, 'utf8').replace(/\r?\n$/, '')));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
