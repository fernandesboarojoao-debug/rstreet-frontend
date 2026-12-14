(() => {
  const {pref,config,options,suggest,read,write,labels,sizes,cash,total,track}=Street;
  const $=s=>document.querySelector(s), root=$('#studio'), dialog=$('#sheet');
  const icon=n=>'<svg aria-hidden="true"><use href="studio-icons.svg#'+n+'"/></svg>';
  const esc=s=>String(s).replace(/[&<>"']/g,v=>'&#'+v.charCodeAt(0)+';');
  const tool=(act,title,symbol,cls='icon',more='')=>`<button class="${cls}" data-act="${act}" title="${esc(title)}" aria-label="${esc(title)}" ${more}>${icon(symbol)}</button>`;
  let timer;
  function say(msg){
    clearTimeout(timer);
    const t=$('#toast');
    (dialog.open?dialog:document.body).append(t); t.textContent=msg;
    timer=setTimeout(()=>t.textContent='',4600);
  }
  function sheet(title,content){
    document.body.append($('#toast'));$('#toast').textContent='';
    dialog.innerHTML=`<div class="row dialog-head"><h2 id="sheet-title">${esc(title)}</h2>${tool('close','Fechar','X')}</div>`+content;
    if(!dialog.open)dialog.showModal();
    dialog.scrollTop=0;dialog.querySelector('button')?.focus({preventScroll:true});
  }
  dialog.addEventListener('close',()=>{document.body.append($('#toast'));dialog.innerHTML='';});
  const images=new Map();
  // Mask only connected background, so white prints inside a dark garment stay intact.
  async function cutout(p){
    if(images.has(p.id))return images.get(p.id);
    const result=(async()=>{
      const img=new Image();img.src=p.img;await img.decode();
      const w=600,h=Math.round(w*img.height/img.width), c=document.createElement('canvas');
      c.width=w;c.height=h;
      const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(img,0,0,w,h);
      const pixels=ctx.getImageData(0,0,w,h),data=pixels.data,queue=new Int32Array(w*h);
      let tail=0;
      const base=Math.min(253,Math.max(225,data[0]));
      function visit(i){
        const j=i*4;
        if(!data[j+3]||Math.min(data[j],data[j+1],data[j+2])<base-(p.slot===2?5:10))return;
        data[j+3]=0;queue[tail++]=i;
      }
      for(let x=0;x<w;x++){visit(x);visit(w*(h-1)+x);}
      for(let y=0;y<h;y++){visit(y*w);visit(y*w+w-1);}
      for(let head=0;head<tail;head++){
        const i=queue[head];
        if(i%w)visit(i-1);
        if(i%w<w-1)visit(i+1);
        if(i>=w)visit(i-w);
        if(i<w*(h-1))visit(i+w);
      }
      let l=w,r=0,t=h,b=0;
      for(let i=0;i<w*h;i++)if(data[i*4+3]){
        l=Math.min(l,i%w);r=Math.max(r,i%w);t=Math.min(t,Math.floor(i/w));b=Math.max(b,Math.floor(i/w));
      }
      if(r<=l||b<=t)throw Error('Imagem indisponível');
      const out=document.createElement('canvas');out.width=r-l+1;out.height=b-t+1;
      out.getContext('2d').putImageData(pixels,-l,-t);
      return out;
    })();
    images.set(p.id,result);
    return result;
  }
  const photo=p=>`<canvas role="img" aria-label="${p.name}, ${p.color}" data-pic="${p.id}"></canvas>`;
  function hydrate(el){
    const all=Street.catalog();
    el.querySelectorAll('canvas[data-pic]').forEach(async canvas=>{
      const p=all.find(p=>p.id===+canvas.dataset.pic);
      try{
        const img=await cutout(p);
        if(!canvas.isConnected)return;
        canvas.width=img.width;canvas.height=img.height;
        canvas.getContext('2d').drawImage(img,0,0);
      }catch{canvas.outerHTML='<img alt="'+p.name+'" src="'+p.img+'">';}
    });
  }
  const params=new URLSearchParams(location.search), requested=Number(params.get('id'));
  let pin=Street.catalog().find(p=>p.id===requested)?.id;
  let prefs=read('prefs',pref), index=0,looks=[];
  const slot=Street.catalog().find(p=>p.id===pin)?.slot;
  if(pin && sizes[slot].includes(params.get('size')))prefs.sizes[slot]=params.get('size');
  const current=()=>looks[index]||[];
  const key=items=>items.map(p=>p.variant).join('.');
  const saved=()=>read('favorites',[]);
  const sum=()=>total(current());
  function generate(){
    index=0;looks=suggest(prefs,pin);render();
    if(current().length)track('look',current());
  }
  function badge(){$('#badge').textContent=Street.cart().reduce((n,p)=>n+Number(p.qty),0);}
  function render(){
    const items=current(),cfg=config(),has=items.length,liked=saved().some(s=>s.key===key(items));
    badge();
    $('nav [data-act="try"]').hidden=!cfg.tryOn||!cfg.look;
    const intro=`<div class="intro"><p class="label">R Street Studio</p><h1>Monte seu look</h1>
      <div class="toolbar"><div class="row">${esc(prefs.occasion)} · ${esc(prefs.style===prefs.occasion?'Dia a dia':prefs.style)} · ${prefs.budget?'Até '+cash(prefs.budget):'Sem limite de preço'}</div>
      <button class="small" data-act="prefs" aria-label="Preferências" title="Preferências">${icon('SlidersHorizontal')} Preferências</button></div>
      ${Street.active(cfg)?'<p class="sub">'+esc(cfg.campaign)+'</p>':''}</div>`;
    if(!has||!cfg.look){
      root.innerHTML=`<div class="stack"><p class="label">R Street Studio</p><h1>${cfg.look?'Nenhum look disponível':'Studio em pausa'}</h1>
        <p>${cfg.look?'Não encontramos três peças disponíveis para essa seleção. Ajuste tamanhos, orçamento ou confira o carrinho.':'As peças continuam disponíveis no catálogo de teste.'}</p>
        ${cfg.look?'<button class="primary" data-act="prefs">Ajustar preferências</button><button class="small" data-act="reset">Remover filtros e peça fixa</button>':''}
        <a class="outline" href="catalogo.html">Ir ao catálogo</a></div>`;return;
    }
    root.innerHTML=intro+`
      <section class="paper" aria-label="Composição visual do look">
        <div class="row"><span class="tag" aria-live="polite">Look 0${index+1} / 0${looks.length}</span>
        ${tool('like',liked?'Remover dos favoritos':'Salvar look','Heart','round'+(liked?' liked':''),'aria-pressed="'+liked+'"')}</div>
        <div class="art">${items.map(p=>`<button class="p${p.slot}" data-act="swap" data-id="${p.slot}" aria-label="Trocar ${p.name}">${photo(p)}<span class="hot">${icon('Plus')}</span></button>`).join('')}</div>
        ${looks.length>1?`<div class="row controls">${tool('prev','Look anterior','ChevronLeft','round')}
        <div class="dots">${looks.map((l,i)=>`<button data-act="go" data-id="${i}" aria-label="Look ${i+1}" aria-pressed="${index===i}"></button>`).join('')}</div>
        ${tool('next','Próximo look','ChevronRight','round')}</div>`:''}
      </section>
      <section class="details" aria-label="Peças e preços">
        ${items.map(p=>`<div class="line">
          <a href="produto.html?id=${p.id}&amp;tamanho=${p.size}" class="thumb" aria-label="Ver ${p.name}">${photo(p)}</a>
          <div class="info"><small>${p.brand}</small><strong><a href="produto.html?id=${p.id}&amp;tamanho=${p.size}">${p.name}</a></strong>
          <button class="variant" data-act="size" data-id="${p.slot}" aria-label="Tamanho de ${p.name}: ${p.size}">${p.color} · ${p.size} ${icon('ChevronDown')}</button></div>
          <span class="amount">${cash(p.price)}</span>${tool('swap','Substituir '+p.name,'RefreshCw','icon','data-id="'+p.slot+'"')}
        </div>`).join('')}
        <button class="extra row" data-act="${items[3]?'remove':'swap'}" data-id="3">${icon(items[3]?'X':'Plus')}${items[3]?'Remover acessório':'Adicionar acessório'}</button>
        <div class="row total"><span>Total do look</span><div><b>${cash(sum())}</b><small>${Street.installments(sum())}</small></div></div>
        <button class="primary" data-act="buy">${icon('ShoppingBag')} Adicionar look ao carrinho</button>
        ${cfg.tryOn?`<button class="outline" data-act="try">${icon('ScanLine')} Experimentar virtualmente</button>`:''}
      </section>`;
    hydrate(root);
    let start;
    const board=$('.paper');
    board.ontouchstart=e=>{start=e.touches[0];};
    board.ontouchend=e=>{
      if(!start)return;
      const dx=e.changedTouches[0].clientX-start.clientX,dy=e.changedTouches[0].clientY-start.clientY;
      if(Math.abs(dx)>65&&Math.abs(dx)>Math.abs(dy)*1.6)go(index+(dx<0?1:-1));
    };
  }
  function go(i){
    index=(i+looks.length)%looks.length;render();track('look',current());
  }
  function columns(i,items){
    return items.map(v=>`<option ${prefs.sizes[i]===v?'selected':''}>${v}</option>`).join('');
  }
  function prefsPanel(){
    const select=(name,title,list)=>`<label>${title}<select name="${name}">${list.map(v=>`<option ${prefs[name]===v?'selected':''}>${v}</option>`).join('')}</select></label>`;
    const chips=(name,title,list)=>`<fieldset><legend>${title}</legend><div class="sizes">${[...new Set(list)].map(v=>`<button type="button" class="small" data-act="pick" data-kind="${name}" aria-pressed="${prefs[name].includes(v)}">${v}</button>`).join('')}</div></fieldset>`;
    const all=Street.catalog();
    sheet('Suas preferências',`<form id="prefs"><div class="pad">
      <label for="ask">Assistente de estilo · busca local</label>
      <div class="row" style="margin-bottom:16px"><input id="ask" type="search" style="min-width:0" maxlength="140" placeholder="Festa, preto, até 550">
      <button type="button" id="interpret" class="small">Aplicar</button></div>
      <p id="answer" class="sub" role="status"></p>
      <div class="split">${select('occasion','Ocasião',Street.occasions)}${select('style','Estilo',Street.styles)}</div>
      <fieldset><legend>Seus tamanhos</legend><div class="sizes">${sizes.slice(0,3).map((s,i)=>`<label>${labels[i]}<select name="size">${columns(i,s)}</select></label>`).join('')}</div></fieldset>
      <fieldset><label>Orçamento máximo (R$)<input name="budget" type="number" min="0.01" max="999999" step="0.01" inputmode="decimal" placeholder="Sem limite" value="${prefs.budget/100||''}"></label></fieldset>
      ${chips('colors','Cores favoritas',all.map(p=>p.color))}${chips('brands','Marcas favoritas',all.map(p=>p.brand))}
      ${pin?'<fieldset><label><input name="pin" type="checkbox" checked> Manter '+all.find(p=>p.id===pin).name+'</label></fieldset>':''}
      </div><div class="dialog-foot"><button class="primary">${icon('Sparkles')} Montar looks</button></div></form>`);
    $('#interpret').onclick=()=>{
      const norm=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
      const q=norm($('#ask').value).replace(/\bfesta\b/g,'festas').replace(/\bpreta\b/g,'preto').replace(/\bbranca\b/g,'branco');
      const found=[];
      for(const k of ['occasion','style']){
        const v=Street[k==='style'?'styles':'occasions'].find(s=>q.includes(norm(s)));
        if(v){$('#prefs').elements[k].value=v;found.push(v);}
      }
      const max=q.match(/(?:ate|r\$|limite|orcamento)\s*(?:de\s*)?(?:r\$\s*)?(\d+(?:[.,]\d{1,2})?)/);
      if(max){$('#prefs').elements.budget.value=max[1].replace(',','.');found.push('até R$ '+max[1]);}
      const shirt=q.match(/\b(gg|p|m|g)\b/),leg=q.match(/calca\s*(\d\d)/),foot=q.match(/(?:tenis|sapato|calcado)\s*(\d\d)/);
      [shirt,leg,foot].forEach((m,i)=>{
        if(!m||!sizes[i].includes(m[1].toUpperCase()))return;
        $('#prefs').elements.size[i].value=m[1].toUpperCase();found.push(labels[i]+' '+m[1].toUpperCase());
      });
      for(const btn of dialog.querySelectorAll('[data-kind]')){
        const ok=q.includes(norm(btn.textContent))||norm(btn.textContent).startsWith('verde')&&q.includes('verde');
        if(ok)found.push(btn.textContent);
        btn.setAttribute('aria-pressed',String(ok));
      }
      $('#answer').textContent=found.length?'Entendi: '+[...new Set(found)].join(' · '):'Não reconheci o pedido. Confira as opções abaixo.';
    };
    $('#ask').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();$('#interpret').click();}};
    $('#prefs').onsubmit=e=>{
      e.preventDefault();const data=new FormData(e.target);
      const list=k=>Array.from(dialog.querySelectorAll('[data-kind="'+k+'"][aria-pressed=true]'),el=>el.textContent);
      prefs={occasion:data.get('occasion'),style:data.get('style'),colors:list('colors'),brands:list('brands'),
        sizes:[...data.getAll('size'),'UN'],budget:Math.round(Number(data.get('budget'))*100)};
      if(!data.has('pin'))pin=null;
      write('prefs',prefs);dialog.close();generate();
    };
  }
  function alternatives(i){
    const rest=sum()-(current()[i]?.price||0);
    return options(prefs).filter(p=>p.slot===i&&p.id!==current()[i]?.id&&(!prefs.budget||rest+p.price<=prefs.budget)).sort((a,b)=>b.score-a.score);
  }
  function swap(i,fit=false){
    const alt=alternatives(i);
    sheet(i===3?'Acessórios':'Trocar '+labels[i].toLowerCase(),`<div class="pad">
      <p>${alt.length?'Disponíveis no tamanho '+prefs.sizes[i]+(prefs.budget?' e dentro do orçamento.':'.'):'Sem outras opções disponíveis para esses filtros.'}</p>
      ${alt.map(p=>`<button style="width:100%;text-align:left" class="line" data-act="choose" data-id="${p.id}" data-slot="${i}" data-fit="${fit}">
       <span class="thumb">${photo(p)}</span><span class="info"><small>${p.brand}</small><strong>${p.name}</strong><span class="sub">${p.color} · ${p.size}</span></span>
       <span class="amount">${cash(p.price)}</span>${icon('ChevronRight')}</button>`).join('')}
      <button class="outline" data-act="${fit?'try':'prefs'}">${fit?'Voltar ao provador':'Ajustar preferências'}</button></div>`);
    hydrate(dialog);
  }
  function favorites(){
    const fav=saved(),all=Street.catalog();
    const points=read('events',[]).reduce((n,s)=>n+(s.points||0),0);
    sheet('Looks favoritos',`<div class="pad"><p>Clube R Street · ${points} pontos simulados</p><p class="sub">1 ponto por real inteiro no checkout de teste. Sem valor financeiro.</p>${fav.length?'':'<p>Você ainda não salvou nenhum look neste aparelho.</p>'}
    ${fav.map((s,i)=>`<div class="line"><button data-act="restore" data-id="${i}" class="row" aria-label="Abrir look ${i+1}">${s.ids.map(id=>all.find(p=>p.id===id)).filter(Boolean).slice(0,3).map(p=>`<span class="thumb">${photo(p)}</span>`).join('')}</button>
    ${tool('delete','Excluir look','Trash2','icon','data-id="'+i+'"')}</div>`).join('')}</div>`);
    hydrate(dialog);
  }
  async function buy(){
    try{await Street.buy(current());location.href='carrinho.html';}
    catch(e){say(e.message);}
  }
  document.addEventListener('click',e=>{
    const a=e.target.closest('[data-act]');if(!a)return;
    const act=a.dataset.act,i=Number(a.dataset.id),f=saved();
    if(act==='close')dialog.close();
    if(act==='prev'||act==='next'||act==='go'){
      go(act==='go'?i:index+(act==='next'?1:-1));root.querySelector('[data-act="'+act+'"]'+(act==='go'?'[data-id="'+i+'"]':''))?.focus({preventScroll:true});
    }
    if(act==='prefs')prefsPanel();
    if(act==='pick')a.setAttribute('aria-pressed',String(a.getAttribute('aria-pressed')!=='true'));
    if(act==='reset'){pin=null;prefs=structuredClone(pref);write('prefs',prefs);generate();}
    if(act==='swap')swap(i);
    if(act==='remove'){current().pop();render();}
    if(act==='choose'){
      const j=Number(a.dataset.slot), item=alternatives(j).find(p=>p.id===i);
      if(!item)return say('A disponibilidade mudou. Confira as opções.');
      current()[j]=item;render();track('look',current());
      if(a.dataset.fit==='true')window.Fitting.open();
      else dialog.close();
    }
    if(act==='size'){
      const p=current()[i];
      sheet(p.name,`<div class="pad"><p>Tamanho · ${p.color}</p><div class="sizes">${sizes[i].map(v=>{
        const available=options({...prefs,sizes:prefs.sizes.map((s,j)=>j===i?v:s)}).some(q=>q.id===p.id);
        return `<button data-act="resize" class="small" data-id="${i}" aria-pressed="${v===p.size}" ${available?'':'disabled'}>${v}</button>`;
      }).join('')}</div></div>`);
    }
    if(act==='resize'){
      const changed=structuredClone(prefs);changed.sizes[i]=a.textContent;
      const all=options(changed), refreshed=current().map(p=>all.find(q=>q.id===p.id));
      if(refreshed.some(p=>!p)||changed.budget&&total(refreshed)>changed.budget)return say('Há peças indisponíveis.');
      prefs=changed;write('prefs',prefs);
      looks=[refreshed,...suggest(prefs,pin).filter(l=>key(l)!==key(refreshed))].slice(0,3);
      index=0;dialog.close();render();
    }
    if(act==='like'){
      const k=key(current()),on=f.some(s=>s.key===k);
      write('favorites',on?f.filter(s=>s.key!==k):[{key:k,ids:current().map(p=>p.id),prefs},...f].slice(0,30));
      say(on?'Removido dos favoritos.':'Look salvo neste aparelho.');render();
    }
    if(act==='favorites')favorites();
    if(act==='delete'){f.splice(i,1);write('favorites',f);favorites();}
    if(act==='restore'){
      const s=f[i],all=options(s.prefs),items=s.ids.map(id=>all.find(p=>p.id===id));
      if(items.some(p=>!p)){
        const watch=read('watch',[]);
        if(!watch.includes(s.key))write('watch',[...watch,s.key].slice(-30));
        return say('Peça indisponível. Avisaremos neste aparelho quando o conjunto voltar.');
      }
      if(s.prefs.budget&&total(items)>s.prefs.budget)return say('Este look ultrapassou o orçamento salvo.');
      pin=null;prefs=s.prefs;index=0;looks=[items,...suggest(prefs).filter(l=>key(l)!==key(items))].slice(0,3);
      dialog.close();render();
    }
    if(act==='buy')buy();
    if(act==='try' && current().length)window.Fitting.open();
  });
  window.addEventListener('storage',e=>{if(e.key==='rstreet_cart')badge();if(e.key==='studio:settings'){dialog.close();generate();}});
  window.addEventListener('pageshow',badge);
  window.StudioUI={sheet,say,current,cutout,icon,tool,swap,dialog,buy};
  generate();
  const intent=read('intent',null);
  if(intent&&Date.now()-intent.at>1800000&&Street.cart().some(l=>intent.variants.includes(l.produto_variante_id))){
    say('Seu look continua no carrinho. Confira os preços e tamanhos antes de finalizar.');
  }
  const watch=read('watch',[]);
  for(const favorite of saved().filter(s=>watch.includes(s.key))){
    const available=options(favorite.prefs);
    if(favorite.ids.every(id=>available.some(p=>p.id===id))){
      say('Um dos seus looks favoritos voltou a ficar disponível.');
      write('watch',watch.filter(k=>k!==favorite.key));break;
    }
  }
  if(requested&&!pin)say('Peça fora da seleção Studio. Veja outras combinações.');
  if(pin&&params.get('try')==='1'&&current().length)document.addEventListener('DOMContentLoaded',()=>window.Fitting.open());
})();
