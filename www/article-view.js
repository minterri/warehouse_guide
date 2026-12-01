'use strict';

const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

function articleMarkup(a) {
  return `<article class="article"><span class="tag">${a.demo?'ДЕМОНСТРАЦИОННАЯ СТАТЬЯ':esc(db.categories.find(c=>c[0]===a.category)?.[1])}</span><h1>${esc(a.title)}</h1><p class="muted">${esc(a.summary)}</p><div class="article-body">${sanitizeRich(a.richBody||'')}</div><div class="compare">${a.images.map((im,i)=>`<figure class="figure"><button data-image="${i}" aria-label="Увеличить изображение"><img src="${esc(im.src)}" alt="${esc(im.caption)}"></button><figcaption class="${esc(im.kind)}">${esc(im.caption)}</figcaption></figure>`).join('')}</div>${a.rules.length?`<h2>Основные требования</h2><ol>${a.rules.map(r=>`<li>${esc(r)}</li>`).join('')}</ol>`:''}${a.note?`<p class="notice">${esc(a.note)}</p>`:''}</article>`;
}
function bindArticleImages(container, a) {
  container.querySelectorAll('.article-body img').forEach(im=>im.onclick=()=>{$('large').src=im.src;$('large').alt=im.alt;$('viewer').showModal()});
  container.querySelectorAll('[data-image]').forEach(b=>b.onclick=()=>{const im=a.images[Number(b.dataset.image)];$('large').src=im.src;$('large').alt=im.caption;$('viewer').showModal()});
}
$('close').onclick=()=>$('viewer').close();$('viewer').onclick=e=>{if(e.target===$('viewer'))$('viewer').close()};
