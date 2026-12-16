(() => {
  const endpoint='https://rstreet-backend.onrender.com/api/studio';
  fetch(endpoint,{cache:'no-store',signal:AbortSignal.timeout(15000)}).then(async res=>{
    if(!res.ok)return;
    const data=await res.json();
    if(!data.look||![0,1,2].every(slot=>data.items.some(p=>p.slot===slot)))return;
    const banner=document.getElementById('studio-entry');
    if(banner){banner.hidden=false;return;}
    const main=document.getElementById('mainContent');
    if(!main)return;
    function update(){
      const slot=main.querySelector('[data-studio-actions]');
      if(!slot||slot.childElementCount)return;
      const piece=data.items.find(p=>p.productId===Number(slot.dataset.id)&&p.color===slot.dataset.color);
      if(!piece)return;
      const url=new URL('studio.html',location.href);
      url.searchParams.set('id',piece.productId);
      url.searchParams.set('cor',piece.color);
      if(slot.dataset.size)url.searchParams.set('size',slot.dataset.size);
      function link(label){
        const a=document.createElement('a');
        a.className='btn-secondary-act';a.textContent=label;a.href=url.href;slot.append(a);
      }
      link('Monte seu look');
      if(data.tryOn&&piece.slot<3){url.searchParams.set('try','1');link('Experimentar virtualmente');}
    }
    new MutationObserver(update).observe(main,{childList:true,subtree:true});
    update();
  }).catch(()=>{});
})();
