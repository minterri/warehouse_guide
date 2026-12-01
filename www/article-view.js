'use strict';

const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

const comparisonLabels = { good: 'Правильно', bad: 'Неправильно' };

function figureMarkup(image, index) {
  const label = comparisonLabels[image.kind];
  return `<figure class="figure figure--${esc(image.kind)}">
    ${label ? `<strong class="figure-label">${label}</strong>` : ''}
    <button data-image="${index}" aria-label="Увеличить изображение${label ? ': ' + label : ''}">
      <img src="${esc(image.src)}" alt="${esc(image.caption)}">
    </button>
    ${image.caption ? `<figcaption>${esc(image.caption)}</figcaption>` : ''}
  </figure>`;
}

function articleMarkup(article) {
  const gallery = article.images.map((image, index) => ({ image, index }));
  const examples = ['good', 'bad'].flatMap(kind => gallery.filter(item => item.image.kind === kind));
  const otherImages = gallery.filter(item => item.image.kind === 'neutral');
  const body = sanitizeRich(article.richBody || '');
  const category = db.categories.find(item => item[0] === article.category)?.[1];
  return `<article class="article">
    <span class="tag">${article.demo ? 'ДЕМОНСТРАЦИОННАЯ СТАТЬЯ' : esc(category)}</span>
    <h1>${esc(article.title)}</h1>
    <p class="muted">${esc(article.summary)}</p>
    ${examples.length ? `<div class="compare assembly-comparison">
      ${examples.map(({ image, index }) => figureMarkup(image, index)).join('')}
    </div>` : ''}
    ${body || article.rules.length ? `<section class="assembly-explanation">
      <h2>Пояснение по сборке</h2>
      <div class="article-body">${body}</div>
      ${article.rules.length ? `<ol>${article.rules.map(rule => `<li>${esc(rule)}</li>`).join('')}</ol>` : ''}
    </section>` : ''}
    ${otherImages.length ? `<div class="compare">
      ${otherImages.map(({ image, index }) => figureMarkup(image, index)).join('')}
    </div>` : ''}
    ${article.note ? `<p class="notice">${esc(article.note)}</p>` : ''}
  </article>`;
}
function bindArticleImages(container, a) {
  container.querySelectorAll('.article-body img').forEach(im=>im.onclick=()=>{$('large').src=im.src;$('large').alt=im.alt;$('viewer').showModal()});
  container.querySelectorAll('[data-image]').forEach(b=>b.onclick=()=>{const im=a.images[Number(b.dataset.image)];$('large').src=im.src;$('large').alt=im.caption;$('viewer').showModal()});
}
$('close').onclick=()=>$('viewer').close();$('viewer').onclick=e=>{if(e.target===$('viewer'))$('viewer').close()};
