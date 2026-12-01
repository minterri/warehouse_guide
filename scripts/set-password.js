'use strict';

const { setupPassword } = require('../password');

async function main() {
  if (process.env.WAREHOUSE_PASSWORD_HASH) {
    throw Error('Снимите настройку WAREHOUSE_PASSWORD_HASH, чтобы использовать пароль из файла.');
  }
  await setupPassword({ replace: true });
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
