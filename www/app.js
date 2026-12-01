'use strict';
let category = 'all';
let current = null;
function nav(){ $('nav').replaceChildren(...[['all','Все инструкции'],...db.categories].map(([id,label])=>{const b=document.createElement('button');b.textContent=label;b.className=id===category?'active':'';b.onclick=()=>{category=id;current=null;$('search').value='';render()};return b})); }
function render(){nav();const q=$('search').value.trim().toLowerCase(),items=db.articles.filter(a=>a.published);if(current&&!q){const a=items.find(x=>x.id===current);if(a){$('main').innerHTML=`<button class="back" id="back">← К инструкциям</button>${articleMarkup(a)}`;$('back').onclick=()=>{current=null;render()};bindArticleImages($('main'), a);return;}}
const filtered=items.filter(a=>(category==='all'||q||a.category===category)&&(!q||[a.title,a.summary,a.body,a.note,...a.rules,...a.images.map(i=>i.caption)].join(' ').toLowerCase().includes(q)));$('main').innerHTML=`<section class="hero"><span class="tag">СКЛАДСКИЕ ОПЕРАЦИИ</span><h1>${q?'Результаты поиска':esc(db.categories.find(c=>c[0]===category)?.[1]||'Все инструкции')}</h1><p class="muted">Выберите инструкцию, чтобы посмотреть правила и наглядные примеры.</p></section><div class="cards">${filtered.map(a=>`<button class="card" data-id="${esc(a.id)}">${a.images.length?`<img src="${esc(a.images[0].src)}" alt="">`:''}<div><span class="tag">${esc(db.categories.find(c=>c[0]===a.category)?.[1])}</span><strong>${esc(a.title)}</strong><span class="muted">${esc(a.summary)}</span></div></button>`).join('')}</div>${filtered.length?'':'<p class="muted">Инструкции не найдены.</p>'}`;document.querySelectorAll('[data-id]').forEach(b=>b.onclick=()=>{current=b.dataset.id;$('search').value='';render();window.scrollTo(0,0)});}
$('home').onclick=()=>{category='all';current=null;$('search').value='';render()};$('search').oninput=()=>{current=null;render()};
let firstTap = 0;
let taps = 0;
$('home').addEventListener('click', event => {
  if (event.detail === 0) return;

  const now = performance.now();
  if (taps === 0 || now - firstTap > 2000) {
    firstTap = now;
    taps = 0;
  }
  taps += 1;
  if (taps === 5) {
    taps = 0;
    document.dispatchEvent(new Event('warehouse-guide:admin-auth-request'));
  }
});

document.addEventListener('warehouse-guide:admin-auth-request', () => {
  window.location.assign('login.html');
});

initDB().then(render).catch(error => {
  $('main').textContent = 'Ошибка открытия базы: ' + error.message;
});
