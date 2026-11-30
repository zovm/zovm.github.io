(() => {
  const toggle = document.createElement('button'); toggle.type = 'button'; toggle.className = 'menu-toggle'; toggle.setAttribute('aria-label','打开导航菜单'); toggle.setAttribute('aria-expanded','false'); toggle.setAttribute('aria-controls','nav-drawer'); toggle.innerHTML = '<span></span><span></span><span></span>';
  const drawer = document.createElement('dialog'); drawer.id = 'nav-drawer'; drawer.className = 'nav-drawer'; drawer.setAttribute('aria-label','网站导航');
  drawer.innerHTML = `<button class="drawer-close" type="button" aria-label="关闭导航菜单">×</button><p class="drawer-name">曾❤敏</p><nav><a href="./?home=1" data-page="home"><svg viewBox="0 0 24 24"><path d="m3 10 9-7 9 7v11h-6v-7H9v7H3Z"/></svg>主页</a><a href="dailyM.html" data-page="daily"><svg viewBox="0 0 24 24"><path d="M5 3h14v18H5ZM8 7h8M8 11h8M8 15h5"/></svg>dailyM</a><a href="gallery.html" data-page="gallery"><svg viewBox="0 0 24 24"><path d="M3 7h4l2-3h6l2 3h4v13H3Z"/><circle cx="12" cy="13" r="4"/></svg>照相馆</a><a href="gameM.html" data-page="game"><svg viewBox="0 0 24 24"><path d="M7 7h10c3 0 5 10 3 11s-4-3-5-3H9c-1 0-3 4-5 3S4 7 7 7ZM6 11h5M8.5 8.5v5M16 10h.01M18 12h.01"/></svg>gameM</a><a href="foodM.html" data-page="food"><svg viewBox="0 0 24 24"><path d="M5 3v6c0 3 5 3 5 0V3M7.5 3v18M19 3c-5 3-5 9 0 9v9M19 3v9"/></svg>foodM</a><a href="travelM.html" data-page="travel"><svg viewBox="0 0 24 24"><path d="m3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2ZM9 3v16M15 5v16"/><path d="M7 10c4-5 7 9 11 1"/></svg>旅行轨迹</a><a href="healthM.html" data-page="health"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18m-9 3v5m-2.5-2.5h5"/></svg>健康日历</a></nav>`;
  const params = new URLSearchParams(location.search);
  const section = document.body.dataset.journal || document.body.dataset.page || 'home';
  const page = section === 'record' ? params.get('kind') || 'daily' : section;
  [...drawer.querySelectorAll('a[data-page]')].find(link => link.dataset.page === page)?.setAttribute('aria-current','page');
  if(document.body.dataset.galleryPage){document.getElementById('gallery-dialog').append(toggle);document.body.append(drawer);}else document.body.append(toggle,drawer);
  if(params.has('embedded'))drawer.querySelectorAll('a').forEach(a=>a.target='_top');
  if(page!=='welcome'){const credit=document.createElement('footer');credit.className='site-credit';const signature=document.createElement('em');signature.textContent='launched by Z&M';credit.append(signature);if(document.body.dataset.galleryPage)document.getElementById('gallery-dialog').append(credit);else document.body.append(credit);}
  toggle.addEventListener('click', () => { drawer.showModal(); toggle.setAttribute('aria-expanded','true'); });
  drawer.querySelector('.drawer-close').addEventListener('click', () => drawer.close());
  drawer.addEventListener('close', () => toggle.setAttribute('aria-expanded','false'));
  drawer.addEventListener('click', event => { const r=drawer.getBoundingClientRect(); if(event.target===drawer && (event.clientX<r.left || event.clientX>r.right))drawer.close(); });
  drawer.querySelector('[data-page="gallery"]').addEventListener('click', event => { if(window.self!==window.top)return; if(document.getElementById('gallery-dialog')) { event.preventDefault(); drawer.close(); document.dispatchEvent(new Event('open-gallery')); } });
})();
