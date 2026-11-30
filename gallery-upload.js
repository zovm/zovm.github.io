(() => {
  'use strict';
  const dialog = document.createElement('dialog');
  dialog.id = 'album-upload-dialog';
  dialog.className = 'sync-dialog album-upload-dialog';
  dialog.setAttribute('aria-labelledby','album-upload-title');
  dialog.innerHTML = `
    <header class="sync-heading">
      <div>
        <p class="album-upload-destination"></p>
        <h2 id="album-upload-title">添加照片和视频</h2>
      </div>
      <button class="sync-close" type="button" aria-label="关闭上传">×</button>
    </header>
    <form>
      <label class="album-upload-picker">
        <input class="sr-only" id="album-upload-files" type="file"
          accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime,.mov" multiple>
        <span>＋ 选择照片或视频</span>
      </label>
      <ul class="album-upload-previews" aria-label="待添加文件" hidden></ul>
      <label class="album-upload-caption">说明（可选）
        <textarea id="album-upload-caption" rows="2" maxlength="1000"></textarea>
      </label>
      <p class="form-error" role="status" aria-live="polite"></p>
      <div class="album-upload-actions">
        <button class="primary-button" id="album-upload-save" type="submit">添加到相册</button>
        <button class="quiet-button" id="album-upload-local" type="submit" hidden>仅添加到本地</button>
        <button class="quiet-button album-upload-cancel" type="button">取消</button>
      </div>
    </form>`;
  document.body.append(dialog);

  const form = dialog.querySelector('form');
  const files = form.querySelector('#album-upload-files');
  const caption = form.querySelector('#album-upload-caption');
  const previews = form.querySelector('.album-upload-previews');
  const save = form.querySelector('#album-upload-save');
  const local = form.querySelector('#album-upload-local');
  const close = dialog.querySelector('.sync-close');
  const cancel = form.querySelector('.album-upload-cancel');
  const status = form.querySelector('.form-error');
  let album, onSaved, entries = [], busy = false;

  function updateControls() {
    const connected = GitHubSync.connected();
    const cannotSave = busy || !entries.length || GitHubSync.busy();
    save.disabled = local.disabled = cannotSave;
    save.textContent = connected ? '添加并同步' : '添加到相册';
    local.hidden = !connected;
    files.disabled = close.disabled = cancel.disabled = busy;
    previews.querySelectorAll('button').forEach(button => { button.disabled = busy; });
  }

  function renderPreviews() {
    previews.hidden = entries.length === 0;
    previews.replaceChildren();
    for (const entry of entries) {
      const tile = document.createElement('li');
      tile.className = 'album-upload-tile';
      const image = document.createElement('img');
      image.src = entry.preview;
      image.alt = entry.name;
      tile.append(image);
      if (entry.video) {
        const type = document.createElement('span');
        type.className = 'album-upload-type';
        type.textContent = '视频';
        tile.append(type);
      }
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.textContent = '×';
      remove.setAttribute('aria-label','移除 '+entry.name);
      remove.addEventListener('click', () => {
        if (busy) return;
        if (entry.objectURL) URL.revokeObjectURL(entry.objectURL);
        entries = entries.filter(item => item !== entry);
        status.textContent = '';
        renderPreviews();
      });
      tile.append(remove);
      previews.append(tile);
    }
    updateControls();
  }

  files.addEventListener('change', async () => {
    const selected = [...files.files];
    files.value = '';
    if (!selected.length || busy) return;
    if (selected.length + entries.length > 20) {
      status.textContent = '每次最多添加 20 个文件';
      return;
    }
    busy = true;
    updateControls();
    status.textContent = '正在读取照片和视频…';
    const failures = [];
    for (const file of selected) {
      try {
        const item = await MediaKit.prepare(file);
        const asset = item.assets.find(value => value.id === item.id);
        const video = asset.blob.type.startsWith('video/');
        const poster = video ? item.assets.find(value => value.id === asset.posterId)?.blob : asset.blob;
        const objectURL = poster ? URL.createObjectURL(poster) : '';
        entries.push({...item,video,objectURL,preview:objectURL||MediaKit.fallback,name:file.name});
      } catch (error) {
        failures.push(`${file.name}：${error.message||'无法读取'}`);
      }
    }
    busy = false;
    status.textContent = failures.join('；');
    renderPreviews();
  });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (!album || busy || GitHubSync.busy()) return;
    if (!entries.length) {
      status.textContent = '请先选择照片或视频';
      return;
    }
    const publish = GitHubSync.connected() && event.submitter !== local;
    const showSaved = onSaved;
    const count = entries.length;
    busy = true;
    updateControls();
    status.textContent = '正在添加到相册…';
    try {
      await Memories.save({
        id:Memories.uid(),kind:'gallery',albumId:album.id,
        title:album.title,date:SyncModel.shanghaiDate(),note:caption.value.trim(),
        imageIds:entries.map(item => item.id)
      }, entries.flatMap(item => item.assets));
    } catch (error) {
      busy = false;
      updateControls();
      status.textContent = error.message || '无法保存，请检查浏览器存储空间后重试';
      return;
    }
    busy = false;
    dialog.close();
    showSaved(count);
    if (publish) GitHubSync.sync().catch(() => {});
  });

  function dismiss(){if (!busy) dialog.close();}
  close.addEventListener('click',dismiss);
  cancel.addEventListener('click',dismiss);
  dialog.addEventListener('cancel',event => { if (busy) event.preventDefault(); });
  dialog.addEventListener('close', () => {
    for (const entry of entries) if (entry.objectURL) URL.revokeObjectURL(entry.objectURL);
    entries = [];
    album = onSaved = null;
    caption.value = status.textContent = '';
    renderPreviews();
  });
  document.addEventListener('zengmin:account-changed',updateControls);

  window.GalleryUpload = {
    open(target, saved) {
      if (dialog.open || !target || target.children) return;
      album = target;
      onSaved = saved;
      dialog.querySelector('.album-upload-destination').textContent = target.title;
      updateControls();
      dialog.showModal();
      files.click();
    }
  };
})();
