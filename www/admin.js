'use strict';
let draft=null,dirty=false;
const askDiscard=()=>!dirty||confirm('Несохранённые изменения будут потеряны. Продолжить?');
async function commit(next){try{await saveDB(next);return true}catch(e){alert('Не сохранено: '+e.message);return false}}
async function exitAdmin() {
  if (!askDiscard()) return;
  try {
    await requestJSON('/api/logout', { method: 'POST' });
    dirty = false;
    window.location.assign('index.html');
  } catch (error) {
    alert('Выход не выполнен: ' + error.message);
  }
}

function shell(title,html){$('main').innerHTML=`<section class="article admin"><div class="adminbar"><h1>${esc(title)}</h1><button id="exitAdmin">Выйти из админки</button></div>${html}</section>`;$('exitAdmin').onclick=exitAdmin;}
function listAdmin(){dirty=false;draft=null;shell('Управление инструкциями',`<div class="adminbar"><button id="newArticle">+ Новая статья</button><button id="cats">Категории</button><button id="export">Экспорт базы</button><button id="import">Импорт базы</button><input id="importFile" type="file" accept=".json,application/json" hidden></div><input id="adminSearch" placeholder="Поиск статьи"><div id="adminList"></div>`);function rows(){const q=$('adminSearch').value.toLowerCase();$('adminList').innerHTML=db.articles.filter(a=>a.title.toLowerCase().includes(q)).map(a=>`<div class="adminrow"><div><strong>${esc(a.title)}</strong><small>${a.published?'Опубликована':'Черновик'} · ${esc(db.categories.find(c=>c[0]===a.category)?.[1])}</small></div><button data-edit="${esc(a.id)}">Изменить</button><button data-copy="${esc(a.id)}">Копия</button><button data-toggle="${esc(a.id)}">${a.published?'Скрыть':'Опубликовать'}</button><button data-delete="${esc(a.id)}">Удалить</button></div>`).join('')||'<p>Нет статей</p>';for(const b of $('adminList').querySelectorAll('button'))b.onclick=async()=>{const [action,id]=Object.entries(b.dataset)[0];const a=db.articles.find(x=>x.id===id);if(action==='edit')return editArticle(a);if(action==='copy')return editArticle({...structuredClone(a),id:uid(),title:a.title+' — копия',published:false});const n=structuredClone(db);if(action==='delete'){if(!confirm('Удалить статью?'))return;n.articles=n.articles.filter(x=>x.id!==id)}else n.articles.find(x=>x.id===id).published=!a.published;if(await commit(n))rows()};}rows();$('adminSearch').oninput=rows;$('newArticle').onclick=()=>{if(!db.categories.length)return alert('Сначала создайте категорию');editArticle({id:uid(),category:db.categories[0][0],title:'',summary:'',body:'',rules:[],note:'',images:[],published:false,demo:false})};$('cats').onclick=editCategories;$('export').onclick=downloadDB;$('import').onclick=()=>$('importFile').click();$('importFile').onchange=async e=>{try{const f=e.target.files[0];if(!f)return;if(f.size>64*1024*1024)throw Error('Файл больше 64 МБ');const n=validate(JSON.parse(await f.text()));if(confirm('Заменить всю текущую базу? Сначала рекомендуется сделать экспорт.'))if(await commit(n))listAdmin()}catch(err){alert('Импорт не выполнен: '+err.message)}};}
function editArticle(a){draft=structuredClone(a);dirty=false;shell('Редактор статьи',`<button id="backAdmin">← Все статьи</button><form id="editForm"><label>Название<input id="aTitle" required value="${esc(draft.title)}"></label><label>Категория<select id="aCategory">${db.categories.map(c=>`<option value="${esc(c[0])}" ${c[0]===draft.category?'selected':''}>${esc(c[1])}</option>`).join('')}</select></label><label>Краткое описание<textarea id="aSummary">${esc(draft.summary)}</textarea></label><fieldset class="comparison-fields"><legend>Сравнение сборки</legend>
  <div class="comparison-uploads">
    <label class="comparison-upload good">Правильно<input id="goodImageFile" type="file" accept="image/png,image/jpeg,image/webp,image/gif"></label>
    <label class="comparison-upload bad">Неправильно<input id="badImageFile" type="file" accept="image/png,image/jpeg,image/webp,image/gif"></label>
  </div>
  <div id="imageList"></div>
  <label>Дополнительные изображения<input id="imageFile" type="file" accept="image/png,image/jpeg,image/webp,image/gif" multiple></label>
</fieldset>
<p id="bodyLabel">Пояснение по сборке</p>
<div class="editor-frame">
  <div id="richTools" class="rich-tools" role="group" aria-label="Форматирование текста">
    ${[['bold','Жирный','<strong>Б</strong>'],['italic','Курсив','<i>К</i>'],['underline','Подчеркнуть','<u>Ч</u>'],
       ['formatBlock:h2','Заголовок','H₂'],['formatBlock:p','Абзац','¶'],['insertUnorderedList','Маркированный список','• ≡'],
       ['insertOrderedList','Нумерованный список','1 ≡']].map(([command, label, icon]) =>
       `<button type="button" data-command="${command}" aria-label="${label}" title="${label}">${icon}</button>`).join('')}
    <button type="button" id="addTable" aria-label="Вставить таблицу" title="Вставить таблицу">▦</button>
    <button type="button" id="inlineAdd">Вставить фото</button>
    <button type="button" data-command="undo" aria-label="Отменить" title="Отменить">↶</button>
    <button type="button" data-command="redo" aria-label="Повторить" title="Повторить">↷</button>
    <input type="file" id="inlineFile" accept="image/png,image/jpeg,image/webp,image/gif" hidden>
  </div>
  <div id="aBody" class="rich-editor" contenteditable="true" role="textbox" aria-labelledby="bodyLabel" aria-multiline="true">${sanitizeRich(draft.richBody||'')}</div>
</div><label>Правила (каждое с новой строки)<textarea id="aRules" rows="4">${esc(draft.rules.join('\n'))}</textarea></label><label>Предупреждение<textarea id="aNote">${esc(draft.note)}</textarea></label><label class="check"><input id="aPublished" type="checkbox" ${draft.published?'checked':''}> Опубликовать для сотрудников</label><label class="check"><input id="aDemo" type="checkbox" ${draft.demo?'checked':''}> Демонстрационный материал</label><button id="previewArticle" type="button">Предпросмотр</button><button id="saveArticle" type="submit">Сохранить статью</button></form>`);setupRichEditor();$('backAdmin').onclick=()=>{if(askDiscard())listAdmin()};$('editForm').oninput=()=>dirty=true;function pics(){$('imageList').innerHTML=draft.images.map((im,i)=>`<div class="adminpic adminpic--${im.kind}"><img src="${esc(im.src)}" alt=""><div><input data-caption="${i}" placeholder="Подпись" value="${esc(im.caption)}"><select data-kind="${i}">${[['neutral','Обычная'],['good','Правильно'],['bad','Неправильно']].map(([v,l])=>`<option value="${v}" ${v===im.kind?'selected':''}>${l}</option>`).join('')}</select><button type="button" data-up="${i}" ${i===0?'disabled':''}>↑</button><button type="button" data-down="${i}" ${i===draft.images.length-1?'disabled':''}>↓</button><button type="button" data-remove="${i}">Удалить</button></div></div>`).join('');$('imageList').querySelectorAll('[data-caption]').forEach(el=>el.oninput=()=>{draft.images[+el.dataset.caption].caption=el.value;dirty=true});$('imageList').querySelectorAll('[data-kind]').forEach(el=>el.onchange=()=>{draft.images[+el.dataset.kind].kind=el.value;el.closest('.adminpic').className='adminpic adminpic--'+el.value;dirty=true});$('imageList').querySelectorAll('button').forEach(b=>b.onclick=()=>{const [k,v]=Object.entries(b.dataset)[0],i=+v;if(k==='remove')draft.images.splice(i,1);else{const j=i+(k==='up'?-1:1);[draft.images[i],draft.images[j]]=[draft.images[j],draft.images[i]]}dirty=true;pics()});}pics();
const galleryInputs = [['goodImageFile', 'good'], ['badImageFile', 'bad'], ['imageFile', 'neutral']];
for (const [id, kind] of galleryInputs) {
  $(id).onchange = async event => {
    const target = draft;
    const files = [...event.target.files];
    const controls = [...galleryInputs.map(([input]) => $(input)), $('saveArticle'), $('previewArticle')];
    controls.forEach(control => control.disabled = true);
    try {
      for (const file of files) {
        let src;
        try {
          src = await readEditorImage(file);
        } catch (error) {
          if (draft !== target) return;
          alert(file.name + ': ' + error.message);
          continue;
        }
        if (draft !== target) return;
        const index = kind === 'neutral' ? -1 : target.images.findIndex(image => image.kind === kind);
        if (index === -1) target.images.push({ src, caption: kind === 'neutral' ? file.name : '', kind });
        else target.images[index].src = src;
        dirty = true;
      }
    } finally {
      if (draft === target) {
        pics();
        controls.forEach(control => control.disabled = false);
        event.target.value = '';
      }
    }
  };
}
$('previewArticle').onclick=previewArticle;$('editForm').onsubmit=async e=>{e.preventDefault();Object.assign(draft, readArticleFields());const n=structuredClone(db),i=n.articles.findIndex(x=>x.id===draft.id);if(i<0)n.articles.push(draft);else n.articles[i]=draft;if(await commit(n))listAdmin()};}
function editCategories(){shell('Категории',`<button id="backAdmin">← Все статьи</button><div class="adminbar"><input id="catName" placeholder="Название новой категории"><button id="addCat">Добавить</button></div>${db.categories.map(c=>`<div class="adminrow"><strong>${esc(c[1])}</strong><button data-rename="${esc(c[0])}">Переименовать</button><button data-delcat="${esc(c[0])}">Удалить</button></div>`).join('')}`);$('backAdmin').onclick=listAdmin;$('addCat').onclick=async()=>{const name=$('catName').value.trim();if(!name)return;const n=structuredClone(db);n.categories.push([uid(),name]);if(await commit(n))editCategories()};document.querySelectorAll('[data-rename],[data-delcat]').forEach(b=>b.onclick=async()=>{const n=structuredClone(db),id=b.dataset.rename||b.dataset.delcat,c=n.categories.find(x=>x[0]===id);if(b.dataset.rename){const name=prompt('Новое название',c[1]);if(!name?.trim())return;c[1]=name.trim()}else{if(n.articles.some(a=>a.category===id))return alert('Сначала перенесите или удалите статьи этой категории');if(!confirm('Удалить категорию?'))return;n.categories=n.categories.filter(x=>x[0]!==id)}if(await commit(n))editCategories()});}
window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue=''}});

function readEditorImage(file) {
  if (!['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(file.type) || file.size > 10 * 1024 * 1024) {
    throw Error('Выберите PNG, JPG, WebP или GIF размером до 10 МБ.');
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => validImage(reader.result) ? resolve(reader.result) : reject(Error('Изображение пустое.'));
    reader.onerror = () => reject(Error('Не удалось прочитать изображение.'));
    reader.readAsDataURL(file);
  });
}

function setupRichEditor(){const ed=$('aBody');let range=null;function remember(){const sel=window.getSelection();if(sel.rangeCount&&ed.contains(sel.getRangeAt(0).commonAncestorContainer))range=sel.getRangeAt(0).cloneRange();}function restore(){ed.focus();const sel=window.getSelection();sel.removeAllRanges();if(range&&ed.contains(range.commonAncestorContainer))sel.addRange(range);else{const r=document.createRange();r.selectNodeContents(ed);r.collapse(false);sel.addRange(r);}}for(const ev of ['keyup','mouseup','input','touchend'])ed.addEventListener(ev,remember);$('richTools').onmousedown=e=>{if(e.target.closest('button')){remember();e.preventDefault();}};for(const b of $('richTools').querySelectorAll('[data-command]'))b.onclick=()=>{restore();const [cmd,arg]=b.dataset.command.split(':');document.execCommand(cmd,false,arg||null);remember();dirty=true;};ed.ondrop=e=>e.preventDefault();ed.onpaste=e=>{e.preventDefault();document.execCommand('insertText',false,e.clipboardData.getData('text/plain'));dirty=true;};$('inlineAdd').onclick=()=>{remember();$('inlineFile').click();};$('inlineFile').onchange=async event=>{
  const [file]=event.target.files;
  event.target.value='';
  if(!file)return;
  try {
    const src=await readEditorImage(file);
    if(!ed.isConnected)return;
    restore();
    document.execCommand('insertImage',false,src);
    remember();
    dirty=true;
  } catch(error) {
    alert(error.message);
  }
};$('addTable').onclick=()=>{restore();document.execCommand('insertHTML',false,'<table><tbody><tr><th>Название</th><th>Описание</th></tr><tr><td>Текст</td><td>Текст</td></tr></tbody></table><p><br></p>');remember();dirty=true;};}

function readArticleFields() {
  return {
    title: $('aTitle').value.trim(),
    category: $('aCategory').value,
    summary: $('aSummary').value,
    body: $('aBody').innerText,
    richBody: sanitizeRich($('aBody').innerHTML),
    rules: $('aRules').value.split('\n').map(rule => rule.trim()).filter(Boolean),
    note: $('aNote').value,
    published: $('aPublished').checked,
    demo: $('aDemo').checked
  };
}

function previewArticle() {
  const article = { ...draft, ...readArticleFields() };
  const content = $('articlePreviewContent');
  content.innerHTML = articleMarkup(article);
  bindArticleImages(content, article);
  $('articlePreview').showModal();
}

$('articlePreview').addEventListener('close', () => {
  $('articlePreviewContent').replaceChildren();
});

initDB({ writable: true }).then(listAdmin).catch(error => {
  $('main').textContent = 'Ошибка открытия базы: ' + error.message;
});
