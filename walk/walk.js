(() => {
  'use strict';
  const $ = name => document.getElementById(name);
  const art=$('painting'),g=art.getContext('2d',{alpha:false}),stage=$('stage');
  const route=$('journey'),meter=$('progress'),stops=Array.from(document.querySelectorAll('.stop'));
  const forward=$('forward'),back=$('retreat'),auto=$('auto');
  // A continuous lantern ribbon. Window positions are computed from each
  // original aspect ratio so no face/photo is cropped when the screen narrows.
  const memoryList=[
    [1,'花树下',960/540],[5,'散步时的晚霞',860/645],[3,'日常片段',468/640],
    [6,'两杯饮料',860/645],[2,'水族馆',540/960],[7,'水母缸前比心',860/645],
    [8,'一对猫咪头像',812/406],[10,'写着彼此名字的拼豆小猫',860/484],
    [9,'拼图',860/645],[11,'公交车与日常',456/642],[4,'网站里的爱心',864/434],
    [12,'牵手',645/860],[13,'蛋糕',645/860],[14,'两枚戒指',860/645]
  ];
  const groupHeads=[0,4,8,11];
  const groupFor=i=>i<0?-1:i<4?0:i<8?1:i<11?2:3;
  const memories=memoryList.map(([id,label,ratio],i)=>({
    id,label,ratio,group:groupFor(i),node:$('m'+id),img:$('p'+id),
    clip:(id===3||id===11)?$('v'+id):null,visible:false,active:false,
    w:0,h:0,soft:0,center:0,scale:1
  }));
  const lanterns=$('lanterns'),viewer=$('viewer');
  const bigClip=$('largeClip'),bigPhoto=$('largePhoto');
  let unlocked=-1,viewIndex=-1,layoutKey='',lightPosition=0;
  const reduce=window.matchMedia('(prefers-reduced-motion: reduce)');
  const clamp=(x,lo=0,hi=1)=>Math.max(lo,Math.min(hi,x));
  const mix=(a,b,q)=>a+(b-a)*q;
  const ease=t=>{t=clamp(t);return t*t*(3-2*t);};
  const PI=Math.PI,TAU=PI*2;
  let w=0,h=0,density=1,ready=false,pictures=[];
  let position=0,manual=0,facing=1,nextStep=null,automatic=false,walking=false;
  let stride=0,time=0,last=0,raf=0,ending=0,together=false;
  let hold=null,soundOn=false,gather=[false,false,false,false];
  let sparkle=null,stamp='',current=-1,resumeWalk=false,lastPct=-1;
  const image=src=>new Promise((ok,no)=>{
    const im=new Image();im.onload=()=>ok(im);im.onerror=no;im.src=src;
  });
  const flecks=Array.from({length:49},(_,i)=>({
    a:(i*.61803398875+.271)%1,b:(i*.382+.14*i*i+.019)%1,
    spin:Math.sin(51*i+6)*Math.PI,speed:.4+(.382*i+.07)%1,size:.46+(.33*i)%1
  }));
  function fit(){
    const b=stage.getBoundingClientRect();if(!b.width||!b.height)return;
    const d=Math.min(2,window.devicePixelRatio||1,Math.sqrt(2400000/(b.width*b.height)));
    if(Math.abs(w-b.width)<.1&&Math.abs(h-b.height)<.1&&density===d)return;
    w=b.width;h=b.height;density=d;art.width=Math.round(w*d);art.height=Math.round(h*d);
    g.setTransform(art.width/w,0,0,art.height/h,0,0);g.imageSmoothingEnabled=true;g.imageSmoothingQuality='high';
    if(ready){layoutMemory();paint();}
  }
  // The first row contains a three-pose gait, below it are rest, waiting and embrace.
  // Each anchor is the ground contact point in the original transparent atlas.
  const poses=[
    [79,6,348,502,239,502,490], [570,6,222,504,698,504,491], [1015,7,341,503,1166,504,489],
    [138,523,157,592,231,1108,577],[581,547,216,568,692,1109,554],[1025,520,294,598,1168,1110,582]
  ];
  function character(f,x,y,size,face=1,bend=0,alpha=1){
    const [u,v,sw,sh,cx,cy,nat]=poses[f], s=size/nat;
    g.save();g.globalAlpha*=alpha;g.translate(x,y);g.scale(face,1);g.rotate(bend);
    g.drawImage(pictures[1],u,v,sw,sh,(u-cx)*s,(v-cy)*s,sw*s,sh*s);g.restore();
  }

  // The paper cutout's hip, knee and shoe zones stretch independently between
  // the painted contact and passing poses. Pre-render once instead of doing
  // dozens of narrow draw calls every frame on a high-density phone screen.
  const gait=[];
  function makeGait(){
    for(let i=0;i<24;i++){
      const at=i/24, swing=Math.cos(at*TAU), amount=Math.abs(swing);
      const type=amount<.39?1:swing>0?0:2;
      const [u,v,sw,sh,cx,cy,nat]=poses[type];
      const c=document.createElement('canvas');c.width=sw;c.height=sh;
      const ctx=c.getContext('2d');ctx.imageSmoothingEnabled=true;
      const center=cx-u;
      for(let y=0;y<sh;y+=3){
        const fromHead=y/sh;
        const shoulder=ease((fromHead-.21)/.22)*(1-ease((fromHead-.41)/.13));
        const shin=ease((fromHead-.52)/.46);
        let scale=1, dx=0;
        if(type!==1){
          scale=1-(1-amount)*(.26*shoulder+.74*shin);
          dx=2.5*Math.sin(at*TAU)*shoulder;
        }else{
          // Roll the raised heel through before setting the other foot down.
          dx=-Math.sin(at*TAU*2)*22*shin;
          scale=1+.07*shoulder*Math.sin(at*TAU*2);
        }
        const strip=Math.min(3,sh-y);
        ctx.drawImage(pictures[1],u,v+y,sw,strip,center*(1-scale)+dx,y,sw*scale,strip);
      }
      gait.push([c,center,cy-v,nat]);
    }
  }
  function walkPose(x,y,s,dir){
    const cycle=stride%1, angle=cycle*TAU;
    const [c,center,base,nat]=gait[Math.round(cycle*24)%24];
    const sway=reduce.matches?0:Math.cos(angle*2);
    const scale=s*(.991-.012*sway)/nat;
    g.save();g.translate(x,y);g.scale(dir,1);g.rotate(.012*Math.sin(angle));
    g.drawImage(c,-center*scale,-base*scale,c.width*scale,c.height*scale);
    g.restore();
  }
  function footShadow(x,y,r){
    g.save();g.translate(x,y);g.scale(1,.18);
    const halo=g.createRadialGradient(0,0,0,0,0,r);
    halo.addColorStop(0,'#57354c60');halo.addColorStop(1,'#60364100');
    g.fillStyle=halo;g.fillRect(-r,-r,r*2,r*2);g.restore();
  }
  function glow(x,y,r,strength=1){
    g.save();g.globalAlpha*=strength;
    const l=g.createRadialGradient(x,y,0,x,y,r);
    l.addColorStop(0,'#fffbe9');l.addColorStop(.34,'#ffe28eae');l.addColorStop(1,'#ffd47800');
    g.fillStyle=l;g.fillRect(x-r,y-r,2*r,2*r);g.restore();
  }
  function star(x,y,size,fill){
    g.save();g.translate(x,y);g.scale(size,size);g.fillStyle=fill;
    g.beginPath();g.moveTo(0,-1);
    g.quadraticCurveTo(.1,-.1,1,0);g.quadraticCurveTo(.1,.1,0,1);
    g.quadraticCurveTo(-.1,.1,-1,0);g.quadraticCurveTo(-.1,-.1,0,-1);
    g.fill();g.restore();
  }
  function heart(x,y,r,fill){
    g.save();g.translate(x,y);g.scale(r/12,r/12);g.fillStyle=fill;
    g.beginPath();g.moveTo(0,10);g.bezierCurveTo(-17,0,-13,-15,-3,-10);
    g.quadraticCurveTo(-1,-9,0,-6);g.bezierCurveTo(7,-16,22,-6,0,10);
    g.fill();g.restore();
  }
  function scatter(x,y,age,isLove){
    if(age<0||age>1||reduce.matches)return;
    g.save();g.globalAlpha*=Math.sin(PI*age)**.65;
    for(let i=0;i<16;i++){
      const a=i*2.4, f=flecks[i], d=(.04+.145*age)*h*f.speed;
      const xx=x+Math.sin(a)*d,yy=y+Math.cos(a)*d-age*h*.14;
      if(isLove&&i%3===0)heart(xx,yy,5*f.size+2,'#ffd2d1');
      else star(xx,yy,5*f.size+1.5,i%2?'#fff9ce':'#f8bd53');
    }
    g.restore();
  }
  // Light is cumulative along one uninterrupted walk. The changing reflection,
  // suspended points of light, and foreground embers scroll at different rates.
  function paintSky(p,t){
    const background=pictures[0],v=position/5;
    const k=Math.max(w/background.naturalWidth,h/background.naturalHeight);
    const scale=k*(reduce.matches?1:mix(1.31,1.012,ease(v)));
    const dw=background.naturalWidth*scale,dh=background.naturalHeight*scale;
    const focus=reduce.matches ? 0.52:mix(.034,.54,v);
    g.drawImage(background,(w-dw)*focus,(h-dh)*.855,dw,dh);
    const progress=.16*ease(position/1.05)+.18*ease((position-1.05)/1.03)+
      .2*ease((position-2.05)/1.06)+.17*ease((position-3.06)/1.04)+
      .29*ease((position-4.08)/.91);
    const shadow=g.createLinearGradient(0,0,0,h);
    const m=1-progress;
    shadow.addColorStop(0,'rgba(7,9,27,'+.92*m+')');
    shadow.addColorStop(.59,'rgba(8,12,34,'+.955*m+')');
    shadow.addColorStop(1,'rgba(9,12,29,'+.911*m+')');
    g.fillStyle=shadow;g.fillRect(0,0,w,h);
    const vignet=g.createRadialGradient(w*.5,h*.56,h*.24,w*.5,h*.5,Math.hypot(w,h)*.59);
    vignet.addColorStop(0,'#08091e00');vignet.addColorStop(1,'rgba(9,11,25,'+(.08+.73*m)+')');
    g.fillStyle=vignet;g.fillRect(0,0,w,h);
    g.save();g.translate(p.hero,p.base);g.scale(1,.22);
    glow(0,-10,p.s*.76,.19+.24*progress);g.restore();
    if(p.appear)glow(p.girl,p.base-p.s*.48,p.s*.99,.47*p.appear);
    for(let i=0;i<flecks.length;i++){
      const f=flecks[i];
      const amount=.205+.53*ease((progress-.8*f.a)/.39);
      if(i%4&&progress<.83*f.a-.1)continue;
      const x=w*((f.a+.013*Math.sin(.41*t+f.spin)+10-(reduce.matches?0:position)*.056*f.speed)%1);
      const y=h*(.04+f.b*.67)+Math.sin(t*.41+f.spin)*3;
      const r=f.size*(.76+.24*Math.cos(t*f.speed+f.spin))*clamp(h/320,1,1.7);
      g.save();g.globalAlpha=amount;
      if(i%5===0)star(x,y,r*2.24,'#fffcdd');else{
        g.fillStyle='#ffedc4';g.beginPath();g.arc(x,y,r*.92,0,TAU);g.fill();
      }
      g.restore();
    }
  }
  function lightPath(p,t){
    // The brightest specks mark the approaching memories, not controls.
    const speed=reduce.matches?0:position;
    for(let i=0;i<30;i++){
      const f=flecks[i],u=(f.a+11-speed*.51+.018*Math.sin(t*f.speed+f.spin))%1;
      const x=u*w, y=h*(.835+.153*f.b)-Math.sin(t*.7+f.spin)*2;
      const near=1-clamp((x-p.hero)/(w*.81));
      const r=clamp(.021*h,5,14)*f.size;
      const bright=.45+.39*Math.sin(f.spin+t*1.22);
      const a=clamp((.07+position*.11+near*.21)*bright,0,.56);
      glow(x,y,r,a);star(x,y,r*.18,'rgba(255,246,181,'+(a+.12)+')');
    }
    if(together)return;
    const tx=p.hero+Math.min(p.s*.59,w*.214)*(1-ease((position-4.12)/.83));
    const ty=p.base-p.s*(.41+.065*Math.sin(t*1.2));
    if(position<4.8){
      const alpha=1-ease((position-4.1)/.7);
      g.save();g.globalAlpha=alpha;glow(tx,ty,p.s*.154,.74);
      star(tx,ty,p.s*.048,'#fffbe1');g.restore();
    }
  }
  function points(){
    const q=clamp(position/5);
    const s=Math.min(h*mix(.333,.388,ease((position-4)/1)),w*.424);
    const goal=w*.503;
    const from=Math.max(w*.133,s*.37);
    const start=Math.min(goal-s*.195,w*.365);
    const near=ease((position-4.04)/.96),appear=ease((position-4)/.44);
    const hero=mix(mix(from,start,clamp(q/.805)),goal-s*.109,near);
    const girl=mix(w-Math.max(w*.24,s*.37),goal+s*.112,ease((position-4.55)/.45));
    return {hero,girl,s,goal,base:h*.858,appear};
  }
  function paint(){
    if(!ready||!w||!h)return;
    const t=reduce.matches?0:time,p=points();
    const {hero,girl,goal,base,s,appear}=p;
    const arrive=ease((ending-.12)/1.35);
    const zoom=reduce.matches?1:1+arrive*Math.min(.385,Math.max(0,.47*w/h));
    g.save();g.translate(goal,h*.72);g.scale(zoom,zoom);g.translate(-goal,-h*.72);
    paintSky(p,t);lightPath(p,t);
    const b=Math.sin(t*2.16)*.003,fade=together?ease(ending/.34):0;
    if(appear>0){
      footShadow(girl,base+2,s*.24*appear);
      if(fade<1)character(4,girl,base,s*(.958-b),1,-.014*appear,(1-fade)*appear);
    }
    footShadow(hero,base+2,s*.22);
    if(fade<1){
      if(walking&&!together&&position<4.914)walkPose(hero,base,s,facing);
      else character(3,hero,base,s*(1+b),facing,0,1-fade);
    }
    if(together){
      character(5,goal,base,s*(1+b*.8),1,.009*Math.sin(t*1.63),fade);
      g.save();g.globalAlpha*=fade;
      const peak=base-s*1.085;
      glow(goal,peak,s*.155,.79);heart(goal,peak,s*.062*(1+.05*Math.cos(4*t)),'#be415b');
      scatter(goal,base-s*.69,(ending-.09)/1.57,true);g.restore();
    }else{
      // The first steps are almost silhouettes; the scarf and coat gradually
      // regain their warm colour as the memories illuminate the promenade.
      g.fillStyle='rgba(7,9,28,'+(Math.max(0,.32-position*.085))+')';
      g.fillRect(0,0,w,h);
    }
    if(sparkle)scatter(sparkle.x,sparkle.y,(time-sparkle.since)/.98,together);
    g.restore();
  }

  function pauseMovie(m){
    if(m.clip){m.clip.pause();m.active=false;m.img.hidden=false;m.clip.hidden=true;}
  }
  function playMovie(m){
    if(!m.clip||m.active||reduce.matches||viewer.open||document.hidden)return;
    m.active=true;const el=m.clip;
    el.muted=true;el.hidden=false;m.img.hidden=true;
    if(el.readyState>0)el.currentTime=0;
    const attempt=el.play();
    if(attempt)attempt.catch(()=>{if(m.active){m.img.hidden=false;el.hidden=true;}});
  }
  function pauseMovies(){memories.forEach(m=>{if(m.active)pauseMovie(m);});}
  function layoutMemory(){
    // Position is in path units. Every still and both moving clips pass
    // through the focus point while the player advances; none requires a tap.
    if(!w||!h)return;
    const narrow=w/h<1.16;
    const key=[w,h,reduce.matches].join('/');
    if(key!==layoutKey){
      layoutKey=key;
      const gap=clamp(Math.min(w,h)*.011,3,7);
      for(const m of memories){
        const mh=Math.min(h*(narrow ? 0.41:.404),w*(narrow ? 0.59:.374)/m.ratio);
        m.h=mh+gap*2;m.w=mh*m.ratio+gap*2;
        m.node.style.width=m.w+'px';m.node.style.height=m.h+'px';
        m.node.style.setProperty('--gutter',gap+'px');
      }
    }
    const active=position>.084&&position<4.18;
    if(!active){
      lanterns.hidden=true;
      for(const m of memories)if(m.visible){
        m.node.hidden=true;m.visible=false;if(m.active)pauseMovie(m);
      }
      return;
    }
    const dim=reduce.matches?1:Math.min(ease((position-.084)/.25),ease((4.18-position)/.254));
    lanterns.hidden=false;lanterns.style.opacity=dim;
    const focus=reduce.matches?Math.round(lightPosition):lightPosition;
    const anchor=clamp(Math.floor(focus),0,memories.length-2);
    let cursor=0;
    for(let i=0;i<memories.length;i++){
      const m=memories[i],d=Math.abs(i-focus),f=Math.exp(-d*d*.68);
      m.soft=f;
      m.scale=.595+.405*f;
      const span=m.w*m.scale;
      // Modest overlap at the sides recalls prints threaded on one string.
      const portion=span*(narrow ? 0.863:.904);
      m.center=cursor+portion/2;
      cursor+=portion+Math.min(h*.013,w*.009);
    }
    const center=mix(memories[anchor].center,memories[anchor+1].center,focus-anchor);
    const origin=w*(narrow ? 0.5:.52);
    for(let i=0;i<memories.length;i++){
      const m=memories[i],d=i-focus,abs=Math.abs(d);
      const x=origin+m.center-center;
      const opacity=(.46+.54*m.soft)*(1-ease((abs-1.88)/1.09));
      const visible=opacity>.025&&x+m.w*m.scale*.55>0&&x-m.w*m.scale*.55<w;
      if(m.visible!==visible){m.visible=visible;m.node.hidden=!visible;}
      if(!visible){if(m.active)pauseMovie(m);continue;}
      const depth=1-m.soft;
      const tilt=reduce.matches?0:(d>0?-1:1)*depth*6.2+Math.sin(i*1.76)*1.36;
      const y=h*(.278-depth*.041+(reduce.matches?0:Math.sin(i*2.32)*.009));
      const zScale=reduce.matches?m.scale:m.scale*(.958+.042*dim);
      m.node.style.zIndex=100-Math.round(abs*20);
      m.node.style.opacity=opacity;
      m.node.style.transform='translate3d('+(x-m.w/2)+'px,'+(y-m.h/2)+'px,0) rotate('+tilt+'deg) scale('+zScale+')';
      m.node.style.setProperty('--light',(.29+.68*m.soft).toFixed(2));
      m.node.tabIndex=abs<1.42?0:-1;
      if(m.clip){
        if(abs<=1.34&&dim>.22)playMovie(m);
        else if(m.active)pauseMovie(m);
      }
    }
  }
  function updateMemory(){
    const raw=(position-.284)*13/(3.875-.284);
    // Gentle easing at the middle of each print, not a stop-and-swap.
    lightPosition=raw-.056*Math.sin(raw*TAU);
    current=position>.084&&position<4.18?clamp(Math.round(lightPosition),0,memories.length-1):-1;
    if(current>=0){
      unlocked=Math.max(unlocked,current);
      const n=groupFor(current);
      if(!gather[n]){
        gather[n]=true;
        const p=points();sparkle={x:p.hero+p.s*.38,y:p.base-p.s*.61,since:time};ring(n);
      }
    }
    layoutMemory();
  }
  function displayMemory(i){
    if(i<0||i>unlocked)return;
    viewIndex=i;
    const m=memories[i],movie=Boolean(m.clip);
    bigClip.pause();bigPhoto.hidden=movie;bigClip.hidden=!movie;
    viewer.setAttribute('aria-label',m.label);
    $('previous').disabled=i===0;$('next').disabled=i===unlocked;
    if(movie){
      bigClip.poster='memory-'+m.id+'.webp';bigClip.src='memory-'+m.id+'.mp4';
      bigClip.muted=true;
      if(!reduce.matches){const a=bigClip.play();if(a)a.catch(()=>{});}
    }else{bigPhoto.src='memory-'+m.id+'.webp';bigPhoto.alt=m.label;}
  }
  function openMemory(i){
    if(i<0||i>=memories.length||viewer.open)return;
    resumeWalk=automatic;pause();pauseMovies();unlocked=Math.max(unlocked,i);
    viewer.showModal();displayMemory(i);
  }
  stops.forEach((s,i)=>s.addEventListener('click',()=>openMemory(groupHeads[i])));
  memories.forEach((m,i)=>m.node.addEventListener('click',()=>openMemory(i)));
  $('previous').addEventListener('click',()=>displayMemory(viewIndex-1));
  $('next').addEventListener('click',()=>displayMemory(viewIndex+1));
  $('close').addEventListener('click',()=>viewer.close());
  viewer.addEventListener('click',ev=>{if(ev.target===viewer)viewer.close();});
  viewer.addEventListener('keydown',ev=>{
    if(ev.target===bigClip)return;
    if(['ArrowLeft','ArrowRight'].includes(ev.key)){
      ev.preventDefault();displayMemory(viewIndex+(ev.key==='ArrowRight'?1:-1));
    }
  });
  viewer.addEventListener('close',()=>{
    bigClip.pause();layoutMemory();if(resumeWalk&&!together)autoState(true);
    resumeWalk=false;last=0;wake();
  });

  // Small, optional music-box notes composed for each light. No files or network.
  let audio=null;
  function tone(hz,delay,volume){
    if(!soundOn||!audio)return;
    const start=audio.currentTime+delay;
    const osc=audio.createOscillator(), amp=audio.createGain();
    osc.type='sine';osc.frequency.value=hz;
    amp.gain.setValueAtTime(.0001,start);
    amp.gain.exponentialRampToValueAtTime(volume,start+.016);
    amp.gain.exponentialRampToValueAtTime(.0001,start+1.54);
    osc.connect(amp);amp.connect(audio.destination);osc.start(start);osc.stop(start+1.61);
  }
  function ring(number){
    const chords=[[523.25,659.25,784],[587.33,739.99,880],[659.25,784,987.77],[587.33,698.46,880],[392,523.25,659.25,784,1046.5]];
    chords[number].forEach((hz,i)=>{tone(hz,i*.145,.062);tone(hz*2.002,i*.145,.008);});
  }
  $('sound').onclick=async()=>{
    try{
      if(!audio)audio=new (window.AudioContext || window.webkitAudioContext)();
      if(!soundOn){await audio.resume();soundOn=true;ring(together?4:Math.max(0,groupFor(current)));}
      else{soundOn=false;await audio.suspend();}
      $('sound').setAttribute('aria-pressed',String(soundOn));
      $('sound').setAttribute('aria-label',soundOn?'关闭琴声':'开启琴声');
      $('soundText').textContent=soundOn?'琴声开':'琴声关';
    }catch{$('soundText').textContent='静音';$('sound').disabled=true;}
  };
  function captions(force=false){
    const pct=Math.round(position*20);
    if(lastPct!==pct||force){
      lastPct=pct;route.style.setProperty('--progress',pct+'%');
      meter.setAttribute('aria-valuenow',String(pct));
    }
    back.disabled=!ready||position<=0;
    const meeting=position>4.21;
    const stampNow=[current,gather.join(''),meeting,together].join('.');
    if(!force&&stampNow===stamp)return;
    stamp=stampNow;
    const description=together?'灯光亮起，两个人在桥边紧紧相拥。':
      meeting?'桥边的灯亮了，女孩出现在前方。':current>=0?'夜路上浮现了一段回忆：'+memories[current].label+'。':'夜色里，男生独自沿路前行。';
    art.setAttribute('aria-label',description);
    meter.setAttribute('aria-valuetext',together?'已相拥':'已点亮 '+(unlocked+1)+' 段回忆');
    stops.forEach((s,i)=>{
      s.classList.toggle('here',i===groupFor(current));s.classList.toggle('gathered',gather[i]);s.disabled=!gather[i];
      s.setAttribute('aria-label',gather[i]?'重看：'+memories[groupHeads[i]].label:'第'+(i+1)+'段回忆，尚未点亮');
    });
    document.querySelector('.heart').classList.toggle('arrived',together);
    $('end').hidden=!together;$('again').hidden=!together;$('actions').hidden=together;
  }
  function autoState(v){
    automatic=v;auto.setAttribute('aria-pressed',String(v));auto.textContent=v?'暂停':'自动走';
  }
  function dropHold(){
    if(hold?.control)hold.control.classList.remove('pressed');
    hold=null;manual=0;
  }
  function pause(){
    dropHold();autoState(false);nextStep=null;walking=false;last=0;wake();
  }
  function moveTo(v){
    v=clamp(v,0,5);
    stride+=Math.abs(position-v)*4.96;
    position=v;
    updateMemory();
    if(position>=5&&!together){
      const focusMoves=$('actions').contains(document.activeElement);
      together=true;ending=reduce.matches?2:0;facing=1;pause();ring(4);
      captions();if(focusMoves)$('replay').focus({preventScroll:true});
    }else if(position<=0&&manual<0){dropHold();walking=false;facing=1;}
    captions();
  }
  function frame(ms){
    raf=0;
    if(!ready||document.hidden||viewer.open)return;
    const dt=last?clamp((ms-last)/1000,0,.064):0;last=ms;time+=dt;
    if(together)ending+=dt;
    if(nextStep!==null&&Math.abs(nextStep-position)<.00001)nextStep=null;
    const dir=automatic?1:manual||((nextStep!==null)?Math.sign(nextStep-position):0);
    walking=dir!==0&&!together;
    if(walking){
      const rate=automatic ? 0.145:.191;
      let distance=dt*rate;
      if(nextStep!==null)distance=Math.min(distance,Math.abs(nextStep-position));
      facing=dir;moveTo(position+distance*dir);
      if(nextStep!==null&&Math.abs(nextStep-position)<.00001){nextStep=null;walking=false;}
    }
    if(sparkle&&time-sparkle.since>1)sparkle=null;
    paint();
    if(!reduce.matches||manual||automatic||nextStep!==null||sparkle||(together&&ending<1.5))wake();
    else last=0;
  }
  function wake(){if(ready&&!raf&&!document.hidden&&!viewer.open)raf=requestAnimationFrame(frame);}
  function begin(dir,kind,control,id){
    if(!ready||together||hold||viewer.open||(!position&&dir<0))return;
    autoState(false);nextStep=null;hold={kind,id,control,since:time,origin:position};
    manual=dir;control.classList.add('pressed');wake();
  }
  function finish(kind,id,shortOK=true){
    if(!hold||hold.kind!==kind||hold.id!==id)return;
    const old=hold,d=manual;dropHold();
    if(shortOK&&time-old.since<.19)nextStep=clamp(old.origin+d*.32,0,5);
    wake();
  }
  function step(direction){
    if(!ready||together||hold||viewer.open)return;
    autoState(false);nextStep=clamp(position+direction*.32,0,5);wake();
  }
  for(const [control,dir] of [[forward,1],[back,-1]]){
    control.addEventListener('pointerdown',ev=>{
      if(ev.button!==0||hold)return;
      if(control.setPointerCapture)control.setPointerCapture(ev.pointerId);
      begin(dir,'pointer',control,ev.pointerId);
    });
    control.addEventListener('pointerup',ev=>finish('pointer',ev.pointerId));
    for(const key of ['pointercancel','lostpointercapture'])control.addEventListener(key,ev=>finish('pointer',ev.pointerId,false));
    control.addEventListener('contextmenu',e=>e.preventDefault());
    // Enter, native click emulation and assistive tech have no pointerdown.
    control.addEventListener('click',ev=>{if(ev.detail===0)step(dir);});
  }
  auto.addEventListener('click',()=>{dropHold();nextStep=null;autoState(!automatic);wake();});
  const directions={ArrowRight:1,ArrowLeft:-1,KeyD:1,KeyA:-1};
  document.addEventListener('keydown',ev=>{
    if(!ready||together||viewer.open||ev.ctrlKey||ev.metaKey||ev.altKey)return;
    if(ev.key==='Escape'){pause();return;}
    const dir=directions[ev.code]||(ev.code==='Space'&&ev.target===document.body?1:0);
    if(!dir)return;
    ev.preventDefault();if(!ev.repeat)begin(dir,'key',dir>0?forward:back,ev.code);
  });
  document.addEventListener('keyup',ev=>finish('key',ev.code));
  art.addEventListener('click',ev=>{
    if(!ready||hold||viewer.open)return;
    const rect=art.getBoundingClientRect(),x=ev.clientX-rect.left;
    if(together){sparkle={x,y:ev.clientY-rect.top,since:time};ring(4);wake();return;}
    if(automatic){pause();return;}
    step(x<points().hero?-1:1);
  });
  $('replay').addEventListener('click',()=>{
    pause();together=false;ending=0;stride=0;sparkle=null;
    gather.fill(false);facing=1;position=0;unlocked=-1;updateMemory();captions(true);paint();
    forward.focus({preventScroll:true});wake();
  });
  window.addEventListener('resize',fit);
  if(window.ResizeObserver)new ResizeObserver(fit).observe(stage);
  window.addEventListener('blur',()=>{if(hold)pause();});
  document.addEventListener('visibilitychange',()=>{
    last=0;
    if(document.hidden){
      if(raf)cancelAnimationFrame(raf);
      raf=0;pauseMovies();bigClip.pause();if(hold)pause();
    }else{layoutMemory();wake();}
  });
  if(reduce.addEventListener)reduce.addEventListener('change',()=>{
    pauseMovies();
    layoutMemory();wake();
  });
  fit();
  Promise.all([image('winter.webp'),image('figures.webp')]).then(all=>{
    pictures=all;makeGait();ready=true;forward.disabled=auto.disabled=false;
    $('load').hidden=true;captions(true);fit();paint();wake();
  }).catch(()=>{
    $('load').textContent='画面未能加载。';
    const retry=document.createElement('button');retry.textContent='重新打开';retry.className='primary';
    retry.addEventListener('click',()=>location.reload());$('load').append(retry);
  });
})();
