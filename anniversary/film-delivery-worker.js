'use strict';
const TOTAL = 18056010;
const CHUNK = 600000;
const FILM = new URL('./film.mp4', self.location.href);
self.addEventListener('install', e => e.waitUntil(self.skipWaiting()));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
 const u = new URL(e.request.url);
 if(u.origin !== FILM.origin || u.pathname !== FILM.pathname || !['GET','HEAD'].includes(e.request.method)) return;
 e.respondWith(movie(e.request));
});
function movie(request) {
 const raw=request.headers.get('Range');
 const m=raw && /^bytes=(\d*)-(\d*)$/.exec(raw);
 const result=new Headers({'Content-Type':'video/mp4','Accept-Ranges':'bytes','Cache-Control':'no-store'});
 const invalid=()=>{
  result.set('Content-Range','bytes */'+TOTAL);
  return new Response(null,{status:416,headers:result});
 };
 let first=0,last=TOTAL-1;
 if(raw) {
  if(!m || (!m[1]&&!m[2])) return invalid();
  if(!m[1]){
   const suffix=Number(m[2]); if(!suffix)return invalid();
   first=Math.max(0,TOTAL-suffix);
  }else{
   first=Number(m[1]); if(m[2])last=Math.min(last,Number(m[2]));
  }
  if(!Number.isSafeInteger(first)||!Number.isSafeInteger(last)||first>last||first>=TOTAL)return invalid();
  result.set('Content-Range','bytes '+first+'-'+last+'/'+TOTAL);
 }
 result.set('Content-Length',String(last-first+1));
 if(request.method==='HEAD')return new Response(null,{status:raw?206:200,headers:result});
 let offset=first;
 const stop = new AbortController();
 const body=new ReadableStream({
  async pull(controller){
   if(offset>last){controller.close();return;}
   try{
    const i=Math.floor(offset/CHUNK);
    const res=await fetch(new URL('./video-parts/p-'+String(i).padStart(2,'0')+'.dat',FILM),{signal:stop.signal});
    if(!res.ok)throw Error('HTTP '+res.status);
    const data=new Uint8Array(await res.arrayBuffer());
    if(data.length!==Math.min(CHUNK,TOTAL-i*CHUNK))throw Error('Invalid part');
    const from=offset-i*CHUNK,to=Math.min(data.length,last+1-i*CHUNK);
    controller.enqueue(data.subarray(from,to));offset+=to-from;
    if(offset>last)controller.close();
   }catch(err){if(!stop.signal.aborted)controller.error(err)}
  },
  cancel(){stop.abort()}
 });
 return new Response(body,{status:raw?206:200,headers:result});
}
