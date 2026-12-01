'use strict';

const { randomBytes, scryptSync, timingSafeEqual } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { createInterface } = require('node:readline/promises');
const { Writable } = require('node:stream');

const dataDir = path.resolve(process.env.WAREHOUSE_DATA_DIR || '.warehouse-data');
const passwordPath = path.join(dataDir, 'admin-password.hash');
const minimumLength = 8;
const maximumLength = 256;

function deriveKey(password, salt) {
  return scryptSync(password, salt, 64, { N: 2 ** 17, maxmem: 160 * 1024 * 1024 });
}

function passwordHash(password) {
  if (password.length < minimumLength || password.length > maximumLength || !password.trim()) {
    throw Error(`Введите пароль длиной от ${minimumLength} до ${maximumLength} символов.`);
  }
  const salt = randomBytes(16);
  return salt.toString('hex') + ':' + deriveKey(password, salt).toString('hex');
}

function checkPassword(password, credential) {
  if (typeof password !== 'string' || password.length > maximumLength) return false;
  const [salt, digest] = credential.split(':').map(value => Buffer.from(value, 'hex'));
  return timingSafeEqual(deriveKey(password, salt), digest);
}

async function setupPassword({ replace = false } = {}) {
  if (!process.stdin.isTTY) {
    throw Error('Запустите npm run password в терминале, чтобы задать пароль.');
  }
  const hidden = new Writable({ write(_chunk, _encoding, done) { done(); } });
  // Force terminal mode so typed characters are never echoed by the terminal.
  const input = createInterface({ input: process.stdin, output: hidden, terminal: true, historySize: 0 });
  const abort = new AbortController();
  input.once('close', () => abort.abort());
  input.once('SIGINT', () => input.close());

  async function ask(prompt) {
    process.stderr.write(prompt);
    try {
      return await input.question('', { signal: abort.signal });
    } finally {
      process.stderr.write('\n');
    }
  }

  let credential;
  try {
    const password = await ask(`Пароль администратора (от ${minimumLength} символов): `);
    credential = passwordHash(password);
    if (await ask('Повторите пароль: ') !== password) throw Error('Пароли не совпадают.');
  } catch (error) {
    if (error.name === 'AbortError') throw Error('Настройка пароля отменена.');
    throw error;
  } finally {
    input.close();
  }

  fs.mkdirSync(dataDir, { recursive: true, mode: 0o700 });
  const temporaryDirectory = fs.mkdtempSync(path.join(dataDir, 'password-'));
  const temporaryFile = path.join(temporaryDirectory, 'hash');
  try {
    fs.writeFileSync(temporaryFile, credential + '\n', { mode: 0o600, flag: 'wx' });
    if (replace) fs.renameSync(temporaryFile, passwordPath);
    else fs.linkSync(temporaryFile, passwordPath);
  } finally {
    fs.rmSync(temporaryDirectory, { recursive: true, force: true });
  }
  console.log('Пароль администратора сохранён.');
  return credential;
}

async function loadPassword() {
  let credential = process.env.WAREHOUSE_PASSWORD_HASH;
  if (!credential) {
    try {
      credential = fs.readFileSync(passwordPath, 'utf8').trim();
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      return setupPassword();
    }
  }
  if (!/^[\da-f]{32}:[\da-f]{128}$/.test(credential)) {
    throw Error('Хеш пароля повреждён или имеет неверный формат.');
  }
  return credential;
}

module.exports = { dataDir, passwordHash, checkPassword, setupPassword, loadPassword };
