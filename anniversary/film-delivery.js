(() => {
 'use strict';
 const v=document.querySelector('.film-player'),b=document.querySelector('#load-film');
 if(!v||!b)return;
 const original='film.mp4?v=redbox3';
 const expectedScript=new URL('film-delivery-worker.js',location.href).href;
 let busy=false,usingWorker=false;
 const setWorker=()=>{
  if(busy||usingWorker||navigator.serviceWorker.controller?.scriptURL!==expectedScript)return;
  usingWorker=true;v.src=original;b.hidden=true;
 };
 const useFallback=async()=>{
  if(busy)return;
  busy=true;b.disabled=true;b.textContent='正在加载…';b.setAttribute('aria-busy','true');
  try{
   const data=new Array(31);
   let i=0;
   await Promise.all(Array.from({length:5},async()=>{
    while(i<data.length){
     const k=i++;
     const src='video-parts/p-'+String(k).padStart(2,'0')+'.dat';
     const r=await fetch(src);if(!r.ok)throw Error('HTTP '+r.status);
     const bytes=await r.arrayBuffer();
     if(bytes.byteLength!==Math.min(600000,18056010-k*600000))throw Error('Invalid part');
     data[k]=bytes;
    }
   }));
   const url=URL.createObjectURL(new Blob(data,{type:'video/mp4'}));
   window.addEventListener('pagehide',e=>{if(!e.persisted)URL.revokeObjectURL(url)},{once:true});
   v.src=url;b.hidden=true;
   await v.play().catch(()=>{});
  }catch{
   busy=false;b.disabled=false;b.textContent='重试播放';
  }finally{b.removeAttribute('aria-busy')}
 };
 b.onclick=useFallback;
 v.addEventListener('error',()=>{
  if(usingWorker && !busy){usingWorker=false;b.hidden=false;b.textContent='重试播放';}
 });
 if('serviceWorker' in navigator){
  navigator.serviceWorker.addEventListener('controllerchange',setWorker);
  navigator.serviceWorker.register('./film-delivery-worker.js',{scope:'./'}).then(setWorker).catch(()=>{});
 }
})();
