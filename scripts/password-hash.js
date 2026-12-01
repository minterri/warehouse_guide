'use strict';

const { readFileSync } = require('node:fs');
const { randomBytes, scryptSync } = require('node:crypto');

const password = readFileSync(0, 'utf8').replace(/\r?\n$/, '');
if (password.length < 16 || password.length > 256) {
  console.error('Введите пароль длиной от 16 до 256 символов.');
  process.exitCode = 1;
} else {
  const salt = randomBytes(16);
  console.log(`${salt.toString('hex')}:${scryptSync(password, salt, 64, { N: 2 ** 17, maxmem: 160 * 1024 * 1024 }).toString('hex')}`);
}
