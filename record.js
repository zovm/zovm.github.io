(() => {
  'use strict';
  const $=id=>document.getElementById(id),params=new URLSearchParams(location.search);
  const kind=SyncModel.kinds.includes(params.get('kind'))?params.get('kind'):'daily';
  const game=kind==='game',food=kind==='food',travel=kind==='travel',gallery=kind==='gallery';
  const health=kind==='health';
  const requestedDate=params.get('date');
  const healthDate=SyncModel.dateOK(requestedDate)?requestedDate:SyncModel.shanghaiDate();
  const id=params.get('id'),isNew=params.has('new');
  let cityId=params.get('city')||'360500',albumId=params.get('album')||'',row=null,photos=[],additions=[],dirty=false,busy=false,viewerIndex=0,timer,deletePending=false;
  let albumTitle='';
  document.body.dataset.journal=travel?'travel':gallery?'gallery':kind;
  $('mood-field').hidden=game||food||travel||gallery||health;$('food-fields').hidden=!food;$('game-name-field').hidden=!game;$('duration-field').hidden=!game;$('record-game-name').required=game;
  if(health)$('record-date').readOnly=true;
  const cityField=document.createElement('label');cityField.textContent='城市';cityField.hidden=!travel;
  const citySelect=document.createElement('select');citySelect.id='record-city';for(const [value,label]of Object.entries(SyncModel.cities)){const option=document.createElement('option');option.value=value;option.textContent=label;citySelect.append(option);}cityField.append(citySelect);$('record-title').parentElement.after(cityField);
  const saveLocal=document.createElement('button');saveLocal.type='submit';saveLocal.className='quiet-button';saveLocal.id='save-local-only';saveLocal.textContent='仅存本地';saveLocal.hidden=!GitHubSync.connected();$('save-record').after(saveLocal);
  const healthConsent=document.createElement('input');
  const healthDisclosure=document.createElement('label');
  if(health){
    saveLocal.textContent='保存并公开同步';
    healthConsent.type='checkbox';
    healthDisclosure.className='health-public-choice';
    healthDisclosure.append(healthConsent,document.createTextNode('将这条健康记录和附件公开发布到网站'));
    document.querySelector('.editor-actions').before(healthDisclosure);
    healthConsent.addEventListener('change',state);
    $('record-view').prepend($('edit-record'));
    $('edit-record').classList.add('health-edit-record');
  }
  const viewerVideo=document.createElement('video');viewerVideo.controls=true;viewerVideo.playsInline=true;viewerVideo.hidden=true;$('viewer-image').after(viewerVideo);
  const viewerError=document.createElement('p');viewerError.className='viewer-media-error';viewerError.hidden=true;viewerVideo.after(viewerError);
  function today(){return SyncModel.shanghaiDate();}
  function toast(text){clearTimeout(timer);$('journal-toast').textContent=text;$('journal-toast').classList.add('visible');timer=setTimeout(()=>$('journal-toast').classList.remove('visible'),4000);}
  function backLink(){
    if(health){
      $('back-records').href='healthM.html?month='+(row?.date||healthDate).slice(0,7);
      $('back-records').textContent='健康日历';
      return;
    }
    const url=travel?`city.html?city=${encodeURIComponent(row?.cityId||cityId)}`:gallery?`gallery.html?album=${encodeURIComponent(row?.albumId||albumId)}`:food?`foodM.html?type=${row?.foodType||params.get('type')||'meal'}`:game?'gameM.html':'dailyM.html';
    $('back-records').href=url;$('back-records').textContent=travel?SyncModel.cities[row?.cityId||cityId]||'旅行轨迹':gallery?'照相馆':food?'foodM':game?'gameM':'dailyM';
  }
  function state(){
    const connected=GitHubSync.connected(),disabled=busy||GitHubSync.busy();
    saveLocal.hidden=!connected;
    $('save-record').textContent=!health&&connected?'保存并同步':'保存到本地';
    $('save-record').disabled=disabled;
    saveLocal.disabled=disabled||(health&&!healthConsent.checked);
    healthDisclosure.hidden=!connected;
  }
  function recordURL(value){
    const query=new URLSearchParams({kind,id:value.id});
    if(health)query.set('date',value.date);
    return 'record.html?'+query;
  }
  const related=document.createElement('nav');
  if(health){
    related.className='health-related';related.setAttribute('aria-label','同日其他记录');related.hidden=true;
    $('detail-photos').after(related);
  }
  async function source(photoId){return MediaKit.resolve(photoId,additions);}
  function thumb(media,alt){const image=document.createElement('img');image.src=media.type==='video'?media.poster:media.src;image.alt=alt;image.loading='lazy';return image;}
  async function show(){
    backLink();$('record-form').hidden=true;$('record-view').hidden=false;$('edit-record').hidden=false;$('delete-record').hidden=false;
    $('detail-title').textContent=row.title;document.title=`${row.title} · 曾❤敏`;
    const details=food?SyncModel.foodDetails(row):null;
    $('detail-meta').textContent=(food&&row.foodType!=='meal'?'收录于 ':'')+row.date.replaceAll('-','.')+(travel?' · '+SyncModel.cities[row.cityId]:food?` · ${{meal:'每日饮食',favorite:'喜欢的',avoid:'不喜欢／忌口'}[row.foodType]} · ${row.person}${row.foodType==='meal'?' · '+row.meal:''}`:game?` · ${row.duration} 分钟`:gallery||health?'':` · ${row.mood}`);
    $('detail-game').hidden=!(game||food);$('detail-game').textContent=food?[row.foodName&&row.foodName!==row.title?row.foodName:'',SyncModel.foodCategories[details.category]||'',details.brand].filter(Boolean).join(' · '):row.gameName;
    $('detail-body').replaceChildren();for(const text of (food?details.note:row.note).split(/\n\s*\n/)){if(!text.trim())continue;const p=document.createElement('p');p.textContent=text;$('detail-body').append(p);}
    photos=[...row.imageIds];$('detail-photos').replaceChildren();
    for(const [index,photoId]of photos.entries()){
      const media=await source(photoId);if(!media)continue;const button=document.createElement('button');button.type='button';button.className='detail-photo';button.setAttribute('aria-label',`${media.type==='video'?'播放视频':'放大照片'} ${index+1}`);button.append(thumb(media,row.title));
      if(media.type==='video'){const mark=document.createElement('span');mark.className='detail-video-mark';mark.textContent='▷';mark.setAttribute('aria-hidden','true');button.append(mark);}
      button.addEventListener('click',()=>openViewer(index));$('detail-photos').append(button);
    }
    if(health){
      const siblings=(await Memories.list('health')).filter(other=>other.date===row.date&&other.id!==row.id);
      related.replaceChildren();related.hidden=siblings.length===0;
      for(const other of siblings){
        const link=document.createElement('a');link.href=recordURL(other);link.textContent=other.title;related.append(link);
      }
    }
  }
  async function renderEditor(){
    $('editor-photos').replaceChildren();
    for(const [index,photoId]of photos.entries()){
      const media=await source(photoId);if(!media)continue;const tile=document.createElement('div');tile.className='editor-photo';const image=thumb(media,`待保存${media.type==='video'?'视频':'照片'} ${index+1}`),remove=document.createElement('button');remove.type='button';remove.textContent='×';remove.setAttribute('aria-label',`移除第 ${index+1} 项`);
      remove.addEventListener('click',()=>{photos=photos.filter(id=>id!==photoId);dirty=true;renderEditor();});tile.append(image,remove);$('editor-photos').append(tile);
    }
  }
  async function edit(){
    additions=[];photos=[...(row?.imageIds||[])];dirty=false;backLink();$('record-view').hidden=true;$('record-form').hidden=false;$('edit-record').hidden=true;$('delete-record').hidden=true;
    $('editor-title').textContent=health?(row?'编辑健康记录':'记录身体状况'):row?'编辑记录':travel?'收藏这一程':gallery?'添加照片和视频':food?'记录食物':game?'记一场游戏':'记录今天';
    $('record-title').value=row?.title||(health?'健康记录':albumTitle);$('record-game-name').value=row?.gameName||'';$('record-date').value=row?.date||(health?healthDate:today());$('record-mood').value=row?.mood||'晴朗';$('record-duration').value=String(row?.duration??60);$('record-note').value=row?.note||'';$('record-error').textContent='';
    if(health)healthConsent.checked=false;
    $('record-food-type').value=row?.foodType||(['meal','favorite','avoid'].includes(params.get('type'))?params.get('type'):'meal');$('record-food-name').value=row?.foodName||'';$('record-person').value=row?.person||'我们';$('record-meal').value=row?.meal||'午餐';
    if(food){const details=SyncModel.foodDetails(row);$('record-food-category').value=row?details.category:(SyncModel.foodCategories[params.get('category')]?params.get('category'):'food');$('record-food-brand').value=details.brand;$('record-note').value=details.note;}
    updateFoodDate();citySelect.value=row?.cityId||cityId;await renderEditor();state();
  }
  function updateFoodDate(){$('meal-field').hidden=$('record-food-type').value!=='meal';$('record-date-label').textContent=food&&$('record-food-type').value!=='meal'?'收录日期':'日期';}
  $('record-food-type').addEventListener('change',updateFoodDate);
  $('record-files').addEventListener('change',async event=>{
    const files=[...(event.target.files||[])];if(!files.length)return;
    if(photos.length+files.length>20){$('record-error').textContent='每条记录最多添加 20 个照片或视频';event.target.value='';return;}
    busy=true;state();$('record-error').textContent='正在整理照片和视频…';
    try{
      const prepared=[];for(const file of files)prepared.push(await MediaKit.prepare(file));
      additions.push(...prepared.flatMap(item=>item.assets));photos.push(...prepared.map(item=>item.id));dirty=true;await renderEditor();$('record-error').textContent='';
    }catch(error){$('record-error').textContent=error.message||'文件读取失败';}finally{busy=false;state();event.target.value='';}
  });
  $('record-form').addEventListener('input',event=>{if(event.target!==healthConsent)dirty=true;});
  $('record-form').addEventListener('submit',async event=>{
    event.preventDefault();if(busy||GitHubSync.busy())return;
    const title=$('record-title').value.trim(),content=$('record-note').value.trim(),note=food?SyncModel.foodNote($('record-food-category').value,$('record-food-brand').value,content):content,gameName=$('record-game-name').value.trim();
    if(gallery&&!photos.length&&(!row||row.imageIds.length)){
      $('record-error').textContent='请先选择照片或视频';return;
    }
    if(!title||(!food&&!note&&!photos.length)||(game&&!gameName)){$('record-error').textContent='请填写标题，并添加正文、照片或视频';return;}
    const publish=GitHubSync.connected()&&(health?event.submitter===saveLocal&&healthConsent.checked:event.submitter!==saveLocal);
    const date=health?(row?.date||healthDate):$('record-date').value;
    const value={id:row?.id||(health?'health-'+date:Memories.uid()),_rev:row?._rev,kind,title,note,gameName,date,mood:$('record-mood').value,duration:game?Number($('record-duration').value):0,foodType:$('record-food-type').value,foodName:$('record-food-name').value.trim()||(food?title:''),person:$('record-person').value,meal:$('record-meal').value,cityId:citySelect.value,albumId:row?.albumId||albumId,imageIds:[...photos]};
    busy=true;state();
    try{
      const keep=new Set(photos);for(const photo of additions)if(keep.has(photo.id)&&photo.posterId)keep.add(photo.posterId);
      const saved=await Memories.save(value,additions.filter(photo=>keep.has(photo.id)));dirty=false;additions=[];
      row=await Memories.get(saved.id);history.replaceState(null,'',recordURL(row));await show();toast('已保存在当前设备');
      if(publish){
        try{const result=await GitHubSync.sync(health?{healthId:saved.id}:{}),target=result.acks?.find(item=>item.store==='records'&&item.id===saved.id)?.targetId||saved.id;row=await Memories.get(target);history.replaceState(null,'',recordURL(row));await show();}catch{}
      }
    }catch(error){$('record-error').textContent=error.message||'未能保存，请检查浏览器存储空间；内容仍保留在这里。';}finally{busy=false;state();}
  });
  $('cancel-edit').addEventListener('click',()=>{dirty=false;if(row){additions=[];show();}else location.href=$('back-records').getAttribute('href');});$('edit-record').addEventListener('click',edit);
  $('delete-record').addEventListener('click',async()=>{
    if(GitHubSync.busy()){toast('请等待同步完成');return;}
    if(!deletePending){deletePending=true;$('delete-record').textContent='确认删除';setTimeout(()=>{deletePending=false;$('delete-record').textContent='删除';},3500);return;}
    try{await Memories.remove(row.id,row._rev);location.replace($('back-records').getAttribute('href'));}catch(error){toast(error.message||'删除未完成，请重试');}
  });
  function stopVideo(){viewerVideo.pause();viewerVideo.removeAttribute('src');viewerVideo.load();viewerVideo.hidden=true;viewerError.hidden=true;}
  async function openViewer(index){
    stopVideo();viewerIndex=(index+photos.length)%photos.length;const media=await source(photos[viewerIndex]);if(!media)return;
    $('viewer-image').hidden=media.type==='video';
    if(media.type==='video'){viewerVideo.poster=media.poster;viewerVideo.src=media.src;viewerVideo.hidden=false;}else{$('viewer-image').src=media.src;$('viewer-image').alt=row.title;}
    $('viewer-prev').hidden=$('viewer-next').hidden=photos.length<2;if(!$('photo-viewer').open)$('photo-viewer').showModal();if(media.type==='video')viewerVideo.play().catch(()=>{});
  }
  viewerVideo.addEventListener('play',()=>document.dispatchEvent(new Event('zengmin:video-play')));
  viewerVideo.addEventListener('error',()=>{if(!viewerVideo.getAttribute('src'))return;const link=document.createElement('a');link.href=viewerVideo.src;link.download='';link.textContent='下载视频';viewerError.replaceChildren(document.createTextNode('此浏览器暂时无法播放，'),link);viewerError.hidden=false;});
  $('viewer-close').addEventListener('click',()=>$('photo-viewer').close());$('photo-viewer').addEventListener('close',stopVideo);$('viewer-prev').addEventListener('click',()=>openViewer(viewerIndex-1));$('viewer-next').addEventListener('click',()=>openViewer(viewerIndex+1));
  $('photo-viewer').addEventListener('keydown',event=>{if(event.target===viewerVideo)return;if(event.key==='ArrowRight')openViewer(viewerIndex+1);if(event.key==='ArrowLeft')openViewer(viewerIndex-1);});
  document.addEventListener('zengmin:account-changed',state);
  addEventListener('beforeunload',event=>{if(dirty){event.preventDefault();event.returnValue='';}});addEventListener('pagehide',()=>viewerVideo.pause());
  (async()=>{
    try{
      await Memories.init();
      if(health&&!id){
        row=(await Memories.list('health')).find(value=>value.date===healthDate);
        if(!row){
          await Memories.refresh();
          row=(await Memories.list('health')).find(value=>value.date===healthDate);
        }
        if(row)await show();else await edit();
      }else if(isNew){
        if(travel&&!SyncModel.cities[cityId])throw new Error('请选择旅行城市');
        if(gallery){
          let catalog=await GalleryData.load(),album=GalleryData.find(albumId,catalog);
          if(!album){await Memories.refresh();catalog=await GalleryData.load();album=GalleryData.find(albumId,catalog);}
          if(!album||album.children)throw new Error('请先从照相馆中选择一个相册');
          albumTitle=album.title;
          $('editor-title').after(document.querySelector('.photo-heading'),$('editor-photos'));
          const note=$('record-note');
          note.parentElement.firstChild.textContent='说明（可选）';note.rows=3;
        }
        await edit();
      }else{row=id?await Memories.get(id):null;if(row&&row.kind===kind)await show();else{$('record-missing').hidden=false;backLink();}}
    }catch(error){toast(error.message||'记录暂时无法读取，请检查浏览器存储权限。');$('record-missing').hidden=false;backLink();}
  })();
})();
