'use strict';

const http = require('node:http');
const { randomBytes, scryptSync, timingSafeEqual } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const sanitize = require('sanitize-html');
const articles = require('./www/articles');
const { validate, validImage, SCHEMA } = require('./www/database');

const origin = new URL(process.env.WAREHOUSE_ORIGIN || 'http://localhost:8000');
const port = Number(process.env.WAREHOUSE_PORT || 8000);
if (origin.protocol !== 'https:' &&
    (origin.protocol !== 'http:' || !['localhost', '127.0.0.1'].includes(origin.hostname))) {
  throw Error('Для сетевого доступа укажите HTTPS-адрес.');
}

const credential = process.env.WAREHOUSE_PASSWORD_HASH || '';
if (!/^[\da-f]{32}:[\da-f]{128}$/.test(credential)) {
  throw Error('Укажите WAREHOUSE_PASSWORD_HASH по инструкции в README.');
}
const [salt, digest] = credential.split(':').map(value => Buffer.from(value, 'hex'));
const sessions = new Map();
const sessionDuration = 30 * 60 * 1000;
const loginWindow = 5 * 60 * 1000;
const loginAttempts = [];
const dataDir = path.resolve(process.env.WAREHOUSE_DATA_DIR || '.warehouse-data');
fs.mkdirSync(dataDir, { recursive: true, mode: 0o700 });
const databasePath = path.join(dataDir, 'database.json');
const defaultDatabase = {
  schemaVersion: SCHEMA,
  categories: [['columns', 'Сборка столбиками'], ['layers', 'Сборка слоями'], ['errors', 'Типовые ошибки']],
  articles: articles.map(article => ({ ...article, published: true, demo: true, body: '' }))
};

function cleanDatabase(database) {
  validate(database);
  if (database.schemaVersion > SCHEMA) throw Error('Версия базы не поддерживается.');
  return {
    schemaVersion: SCHEMA,
    categories: database.categories.map(([id, name]) => [id, name]),
    articles: database.articles.map(article => ({
      id: article.id,
      title: article.title,
      category: article.category,
      summary: article.summary,
      body: article.body,
      richBody: sanitize(typeof article.richBody === 'string' ? article.richBody :
        article.body.replace(/[&<>]/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[character]).replace(/\n/g, '<br>'), {
        allowedTags: ['p', 'div', 'br', 'b', 'strong', 'i', 'em', 'u', 's', 'h2', 'h3', 'ul', 'ol',
          'li', 'blockquote', 'table', 'tbody', 'thead', 'tr', 'td', 'th', 'img', 'span', 'hr'],
        allowedAttributes: { img: ['src', 'alt'] },
        allowedSchemes: [],
        allowedSchemesByTag: { img: ['data'] },
        allowProtocolRelative: false,
        exclusiveFilter: frame => frame.tag === 'img' && !validImage(frame.attribs.src)
      }),
      note: article.note,
      rules: article.rules,
      images: article.images.map(({ src, caption, kind }) => ({ src, caption, kind })),
      published: article.published,
      demo: article.demo === true
    }))
  };
}

let state = fs.existsSync(databasePath)
  ? JSON.parse(fs.readFileSync(databasePath, 'utf8'))
  : { revision: 0, database: defaultDatabase };
state.database = cleanDatabase(state.database);

function persist(database) {
  const next = { revision: state.revision + 1, database };
  const temporary = databasePath + '.tmp';
  fs.writeFileSync(temporary, JSON.stringify(next), { mode: 0o600 });
  fs.renameSync(temporary, databasePath);
  state = next;
}

function json(response, status, value) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  response.end(JSON.stringify(value));
}

function reject(response, status, message) {
  return json(response, status, { error: message });
}

async function readJSON(request, limit) {
  if (request.headers['content-type'] !== 'application/json') {
    throw Object.assign(Error('Требуется JSON.'), { status: 415 });
  }
  const chunks = [];
  let size = 0;
  // Keep the stream open long enough to return the error response.
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > limit) {
      request.resume();
      throw Object.assign(Error('Запрос слишком большой.'), { status: 413 });
    }
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw Object.assign(Error('Некорректный JSON.'), { status: 400 });
  }
}

function sessionCookie(value, maxAge) {
  const secure = origin.protocol === 'https:' ? '; Secure' : '';
  return `warehouse_session=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; SameSite=Strict${secure}`;
}

function sessionToken(request) {
  const token = request.headers.cookie?.match(/(?:^|; *)warehouse_session=([\da-f]{64})(?:;|$)/)?.[1];
  return sessions.has(token) ? token : undefined;
}

function expireSessions(now) {
  for (const [token, expiry] of sessions) {
    if (expiry <= now) sessions.delete(token);
  }
}

async function login(request, response, previousToken) {
  const body = await readJSON(request, 4096);
  const now = Date.now();
  while (loginAttempts.length && now - loginAttempts[0] >= loginWindow) loginAttempts.shift();
  if (loginAttempts.length >= 5) {
    response.setHeader('Retry-After', Math.ceil((loginAttempts[0] + loginWindow - now) / 1000));
    return reject(response, 429, 'Слишком много попыток. Попробуйте позже.');
  }
  loginAttempts.push(now);
  const password = body?.password;
  if (typeof password !== 'string' || password.length > 256 ||
      !timingSafeEqual(scryptSync(password, salt, 64, { N: 2 ** 17, maxmem: 160 * 1024 * 1024 }), digest)) {
    return reject(response, 401, 'Неверный пароль.');
  }
  loginAttempts.length = 0;
  sessions.delete(previousToken);
  const token = randomBytes(32).toString('hex');
  sessions.set(token, now + sessionDuration);
  response.setHeader('Set-Cookie', sessionCookie(token, sessionDuration / 1000));
  return json(response, 200, { ok: true });
}

const assets = new Map([
  ['/', ['index.html', 'text/html']],
  ['/index.html', ['index.html', 'text/html']],
  ['/admin.html', ['admin.html', 'text/html']],
  ['/login.html', ['login.html', 'text/html']],
  ['/style.css', ['style.css', 'text/css']],
  ...['app', 'admin', 'article-view', 'database', 'login', 'store'].map(
    name => [`/${name}.js`, [`${name}.js`, 'text/javascript']])
]);
for (const size of [4, 8, 10]) {
  for (const kind of ['good', 'bad']) {
    const asset = `images/pallet-${size}-${kind}.svg`;
    assets.set('/' + asset, [asset, 'image/svg+xml']);
  }
}

async function handle(request, response) {
  response.setHeader('Content-Security-Policy',
    "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
  response.setHeader('Cache-Control', 'no-store');
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('Referrer-Policy', 'no-referrer');

  if (request.headers.host !== origin.host || !request.url.startsWith('/')) {
    return reject(response, 400, 'Недопустимый адрес.');
  }
  const url = new URL(request.url, origin);
  if (url.origin !== origin.origin) return reject(response, 400, 'Недопустимый адрес.');
  const route = url.pathname;
  const method = request.method;
  if (method !== 'GET' && request.headers.origin !== origin.origin) {
    return reject(response, 403, 'Запрос с другого источника отклонён.');
  }

  expireSessions(Date.now());
  const token = sessionToken(request);

  if (method === 'POST' && route === '/api/login') return login(request, response, token);
  if (method === 'POST' && route === '/api/logout') {
    sessions.delete(token);
    response.setHeader('Set-Cookie', sessionCookie('', 0));
    return json(response, 200, { ok: true });
  }
  if (method === 'GET' && route === '/api/catalog') {
    const { schemaVersion, categories, articles } = state.database;
    return json(response, 200, { database: { schemaVersion, categories, articles: articles.filter(article => article.published) } });
  }
  if (route === '/api/admin/database') {
    if (!token) return reject(response, 401, 'Требуется вход администратора.');
    if (method === 'GET') return json(response, 200, state);
    if (method === 'PUT') {
      const body = await readJSON(request, 64 * 1024 * 1024);
      if ((sessions.get(token) || 0) <= Date.now()) {
        return reject(response, 401, 'Сеанс истёк. Войдите снова.');
      }
      if (body?.revision !== state.revision) {
        return reject(response, 409, 'Данные уже изменились. Обновите страницу перед повторным сохранением.');
      }
      let database;
      try {
        database = cleanDatabase(body.database);
      } catch {
        return reject(response, 400, 'Некорректный формат базы.');
      }
      persist(database);
      return json(response, 200, state);
    }
  }

  if (method === 'GET' && assets.has(route)) {
    if (!token && route === '/admin.html') {
      response.writeHead(303, { Location: '/login.html' });
      return response.end();
    }
    if (!token && route === '/admin.js') return reject(response, 401, 'Требуется вход администратора.');
    const [file, type] = assets.get(route);
    const contents = fs.readFileSync(path.join(__dirname, 'www', file));
    response.writeHead(200, { 'Content-Type': type + '; charset=utf-8' });
    return response.end(contents);
  }
  return reject(response, 404, 'Страница не найдена.');
}

http.createServer((request, response) => {
  handle(request, response).catch(error => {
    if (!error.status) console.error(error.code || error.name);
    if (!response.headersSent) reject(response, error.status || 500, error.status ? error.message : 'Ошибка сервера.');
    else response.end();
  });
}).listen(port, '127.0.0.1', () => console.log(`Warehouse Guide: ${origin.origin}`));
