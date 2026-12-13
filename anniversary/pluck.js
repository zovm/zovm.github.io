(() => {
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 document.querySelectorAll('[data-pluck]').forEach(scene=>{
  const link=scene.querySelector('a.pluck-link');
  if(!link)return;
  let busy=false,leave,fade;
  const finish=()=>location.assign(link.getAttribute('href'));
  const start=e=>{
   if(e.type==='click'&&(e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey))return;
   if(e.type==='keydown'&&e.key!==' ')return;
   if(reduced.matches&&e.type==='click')return;
   e.preventDefault();
   if(busy)return;
   if(reduced.matches){finish();return;}
   busy=true;
   const pose=scene.querySelector('.pluck-pose');
   pose.style.transform=getComputedStyle(pose).transform;
   scene.classList.add('is-plucked');
   fade=setTimeout(()=>scene.classList.add('pluck-fade'),630);
   leave=setTimeout(finish,1040);
  };
  link.addEventListener('click',start);
  link.addEventListener('keydown',start);
  window.addEventListener('pageshow',()=>{
   busy=false;clearTimeout(leave);clearTimeout(fade);
   scene.classList.remove('is-plucked','pluck-fade');
   scene.querySelector('.pluck-pose').style.removeProperty('transform');
  });
 });
})();
