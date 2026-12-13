(() => {
 const cake=document.querySelector('#birthday-cake'), button=document.querySelector('#wish');
 if(!cake||!button)return;
 let out=false;
 button.addEventListener('click',()=>{
  out=!out;cake.classList.toggle('is-out',out);
  button.querySelector('.wish-label').textContent=out?'点亮蜡烛':'吹蜡烛';
 });
})();
