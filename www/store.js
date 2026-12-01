'use strict';
let db, revision;
function sanitizeRich(html){const template=document.createElement('template');template.innerHTML=String(html);const allowed=new Set(['P','DIV','BR','B','STRONG','I','EM','U','S','H2','H3','UL','OL','LI','BLOCKQUOTE','TABLE','TBODY','THEAD','TR','TD','TH','IMG','SPAN','HR']);function clean(node){if(node.nodeType===3)return document.createTextNode(node.textContent);if(node.nodeType!==1)return document.createDocumentFragment();if(['SCRIPT','STYLE','IFRAME','OBJECT','SVG','FORM'].includes(node.tagName))return document.createDocumentFragment();const out=allowed.has(node.tagName)?document.createElement(node.tagName):document.createDocumentFragment();if(node.tagName==='IMG'){const src=node.getAttribute('src');if(!validImage(src))return document.createDocumentFragment();out.setAttribute('src',src);out.setAttribute('alt',node.getAttribute('alt')||'');}for(const child of node.childNodes)out.append(clean(child));return out;}const box=document.createElement('div');for(const n of template.content.childNodes)box.append(clean(n));return box.innerHTML;}
function normalize(data){if(data.schemaVersion>SCHEMA)throw Error('База создана более новой версией приложения');validate(data);const n=structuredClone(data);n.schemaVersion=SCHEMA;for(const a of n.articles){if(typeof a.richBody==='string')a.richBody=sanitizeRich(a.richBody);else {const el=document.createElement('div');el.textContent=a.body;a.richBody=el.innerHTML.replace(/\n/g,'<br>');}}return n;}

async function requestJSON(url, options) {
  if (window.location.protocol === 'file:') {
    throw Error('Запустите сервер командой npm start по инструкции в README и откройте http://localhost:8000.');
  }

  let response;
  try {
    response = await fetch(url, { cache: 'no-store', ...options });
  } catch {
    throw Error('Сервер Warehouse Guide недоступен. Проверьте адрес, подключение и запуск сервера.');
  }
  if (!response.headers.get('Content-Type')?.includes('application/json')) {
    throw Error('По этому адресу нет ответа API Warehouse Guide. Откройте адрес сервера, запущенного через npm start.');
  }
  const result = await response.json();
  if (!response.ok) throw Error(result?.error || 'Сервер не смог обработать запрос.');
  return result;
}

async function initDB({ writable = false } = {}) {
  const result = await requestJSON(writable ? '/api/admin/database' : '/api/catalog');
  db = normalize(result.database);
  revision = result.revision;
}

async function saveDB(next) {
  const result = await requestJSON('/api/admin/database', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ database: normalize(next), revision })
  });
  db = normalize(result.database);
  revision = result.revision;
}

function uid(){return Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);}
function downloadDB(){const url=URL.createObjectURL(new Blob([JSON.stringify(db,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='warehouse-guide-backup.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
