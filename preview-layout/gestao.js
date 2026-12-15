import './studio-core.js';

const asset = path => new URL(path, import.meta.url).href;
const sprite = asset('studio-icons.svg');
class StudioAdmin extends HTMLElement {
 connectedCallback() {
 if(this.shadowRoot)return;
 const root=this.attachShadow({mode:'open'});
 root.innerHTML=`<link rel="stylesheet" href="${asset('studio.css')}">
 <link rel="stylesheet" href="${asset('gestao.css')}">
 <div class="manage">
   <div class="context"><span class="label">Studio · Teste local</span><span id="availability"></span>
    <a class="small" href="${asset('studio.html')}" target="_blank" rel="noopener">Ver Studio <svg aria-hidden="true"><use href="${sprite}#ArrowRight"/></svg></a>
   </div>
   <select id="mobileTab" aria-label="Seção do Studio"></select>
   <div id="tabs" role="group" aria-label="Gestão do Studio"></div>
   <section id="panel"></section>
   <dialog id="sheet" aria-labelledby="title"></dialog><div id="toast" role="status"></div>
 </div>`;
 const {cash,read,write,catalog,config,labels,active}=Street;
 const $=s=>root.querySelector(s),panel=$('#panel'),modal=$('#sheet');
 this.closeEditor=()=>modal.close();
 const icons=['ChartNoAxesColumn','Settings','Warehouse','Shirt','Tag','ImagePlus','Clock'];
 const tabs=['Resumo','Controles','Estoque','Curadoria','Campanhas','Cadastro por foto','Histórico'];
 $('#mobileTab').innerHTML=tabs.map((name,i)=>`<option value="${i}">${name}</option>`).join('');
 $('#mobileTab').onchange=e=>show(Number(e.target.value));
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
 const date=t=>new Date(t).toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'});
 const day=t=>new Date(t).toLocaleDateString('pt-BR');
 const check=(name,text,on)=>`<label><input type="checkbox" name="${name}" ${on?'checked':''}>${text}</label>`;
 const input=(name,text,val='',type='text',props='')=>`<label>${text}<input name="${name}" type="${type}" value="${esc(val)}" ${props}></label>`;
 const heading=(title,desc)=>`<h1>${title}</h1><p>${desc}</p>`;
 const button=(label,action,id='')=>`<button type="button" class="small" data-action="${action}" data-id="${id}">${label}</button>`;
 const submit=label=>`<button class="primary">${label}</button>`;
 const img=p=>`<span class="thumb"><img src="${asset(p.img)}" alt="" loading="lazy"></span>`;
 const stock=p=>p.variants.reduce((n,v)=>n+v.stock,0);
 let tab=0,cfg=config(),items=catalog(),period=1,timer;
 function periodEvents(){
   const start=new Date();start.setHours(0,0,0,0);start.setDate(start.getDate()-period+1);
   return read('events',[]).filter(e=>!period||e.at>=start.getTime());
 }
 function exportStats(){
   const events=periodEvents();
   const rows=[['Referência','Produto','Cor','Estoque','Valor (R$)','Custo (R$)','Exibições','Provas','Carrinhos','Vendas simuladas']];
   for(const p of items){
     const count=k=>events.filter(e=>e.type===k&&e.ids.includes(p.id)).length;
     const price=n=>(n/100).toFixed(2).replace('.',',');
     rows.push([p.ref,p.name,p.color,stock(p),price(p.price),cfg.cost[p.id]!=null?price(cfg.cost[p.id]):'',
       count('look'),count('fit'),count('cart'),count('simulated')]);
   }
   const file=new Blob(['\ufeff',rows.map(r=>r.join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'});
   const a=document.createElement('a');a.download='studio-teste-'+(period||'historico')+'.csv';
   a.href=URL.createObjectURL(file);a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1500);
 }
 function say(s){
   clearTimeout(timer);$('#toast').textContent=s;
   timer=setTimeout(()=>$('#toast').textContent='',3800);
 }
 function save(next,reason,undo=false){
   if(JSON.stringify(config())!==JSON.stringify(cfg)){modal.close();show(tab);return say('Outra aba alterou os dados. Revise e tente de novo.');}
   if(!next || JSON.stringify(next)===JSON.stringify(cfg)&&!undo){modal.close();return say('Nenhuma alteração.');}
   const history=read('history',[]);
   try { write('settings',next); }
   catch { return say('Não foi possível salvar. Confira o espaço do navegador.'); }
   dispatchEvent(new Event('studio:saved'));
   modal.close();
   let message=undo?'Última alteração desfeita.':'Alterações salvas neste aparelho.';
   try {write('history',undo?history.slice(1):[{at:Date.now(),reason,before:cfg},...history].slice(0,30));}
   catch {message='Alteração salva, mas não foi possível registrar o histórico.';}
   const filter=$('#filter [aria-pressed=true]')?.dataset.filterId,query=$('#q')?.value;
   show(tab);
   if(filter){$('#q').value=query;$('[data-filter-id="'+filter+'"]').click();}
   say(message);
 }
 function summary(){
   const events=periodEvents();
   const list=type=>events.filter(e=>e.type===type), sales=list('simulated');
   const revenue=sales.reduce((a,s)=>a+s.value,0),cost=sales.reduce((a,s)=>a+s.cost,0);
   const n=list('cart').length,fit=list('fit'),low=items.filter(p=>p.variants.some(v=>v.stock<=cfg.low));
   const incomplete=sales.some(s=>s.cost==null);
   function rank(rows,key,photos=false){
     const grouped=new Map();
     for(const row of rows)grouped.set(row,(grouped.get(row)||0)+1);
     const top=[...grouped].sort((a,b)=>b[1]-a[1]).slice(0,5);
     return top.map(([k,v])=>{
       const item=photos&&items.find(p=>p.id===Number(k));
       return `<div class="statline">${item?img(item):''}<div class="rank"><div class="row"><span>${esc(key(k))}</span><b>${v}</b></div><meter aria-label="${esc(key(k))}" min="0" max="${top[0][1]}" value="${v}"></meter></div></div>`;
     }).join('')||'<p>Sem atividade neste período.</p>';
   }
   const name=id=>items.find(p=>p.id===+id)?.name||'Peça';
   const metrics=[['Looks exibidos',list('look').length],['Fotos experimentadas',fit.length],['Looks no carrinho',n],
   ['Vendas simuladas',sales.length],['Receita simulada',cash(revenue)],['Ticket médio',sales.length?cash(Math.round(revenue/sales.length)):'—'],
   ['Conversão do carrinho',n?(100*list('cart').filter(ev=>sales.some(s=>s.order===ev.at)).length/n).toFixed(1)+'%':'—'],
   ['Margem bruta simulada',incomplete?'Falta custo':sales.length?cash(revenue-cost):'—'],['Fotos externas recebidas',list('render').length]];
   panel.innerHTML=heading('Visão geral','Até 500 eventos locais. Receita do último look completo por compra simulada, sem taxas e frete.')+
     `<div class="row"><div class="sizes">${[['Hoje',1],['7 dias',7],['Histórico',0]].map(([t,id])=>`<button class="small" aria-pressed="${period===id}" data-action="period" data-id="${id}">${t}</button>`).join('')}</div>
      <button class="small" data-action="report"><svg aria-hidden="true"><use href="${sprite}#Download"/></svg>Exportar CSV</button></div>
      ${active(cfg)?'<small>Campanha: '+esc(cfg.campaign)+'</small>':''}
     <h2>Desempenho do Studio</h2><div class="metrics">${metrics.map(([k,v])=>'<div><small>'+k+'</small><b>'+v+'</b></div>').join('')}</div>
     <div class="insights"><section><h2>Peças mais experimentadas</h2>${rank(fit.flatMap(e=>e.ids),name,true)}</section>
     <section><h2>Looks mais vistos</h2>${rank(list('look').map(e=>e.ids.join(':')),k=>k.split(':').map(name).join(' + '))}</section></div>
     <h2>Ações sugeridas</h2>
     <div class="line"><span>Produtos com tamanho esgotado: ${items.filter(p=>p.variants.some(v=>!v.stock)).length}</span>${button('Ver esgotados','zeros')}</div>
     <div class="line"><span>${items.filter(p=>cfg.cost[p.id]==null).length} produtos sem custo para cálculo da margem</span>${button('Revisar custos','missing')}</div>
     <h2>Reposição · ${low.length} produtos</h2><p>Variações com até ${cfg.low} unidades.</p>
     ${low.sort((a,b)=>Math.min(...a.variants.map(v=>v.stock))-Math.min(...b.variants.map(v=>v.stock))).slice(0,5).map(p=>'<div class="line">'+img(p)+'<div class="info"><strong>'+p.name+'</strong><small>'+p.variants.filter(v=>v.stock<=cfg.low).map(v=>v.size+': '+v.stock).join(' · ')+'</small></div>'+button('Editar','edit',p.id)+'</div>').join('')}
     ${button('Conferir estoque','inventory')}
     <h2>Sem venda simulada no período</h2><p>${items.filter(p=>!sales.some(e=>e.ids.includes(p.id))).map(p=>p.name).join(' · ')||'Nenhuma peça'}</p>
     <h2>Operação local</h2><p>${list('error').length} erro(s) de página detectado(s) neste navegador. Sem envio de registros ou monitoramento em segundo plano.</p>
     <p>Encaixe local gratuito. Se cada uma das ${fit.length} provas usasse FASHN Max Quality 2K: US$ ${(fit.length*.15).toFixed(2)}. Projeção por look completo, não é uma fatura.</p>
     <p>Fidelidade fictícia · ${sales.reduce((n,s)=>n+(s.points||0),0)} pontos simulados. Sem resgate ou valor financeiro.</p>`;
 }
 function controls(){
   panel.innerHTML=heading('Controles','Ajustes válidos só neste navegador, sem alterar a loja oficial.')+
    `<form class="stack">${check('look','Monte seu look',cfg.look)}${check('tryOn','Provador local',cfg.tryOn)}
     ${input('limit','Fotos por navegador por dia',cfg.limit,'number','required min="1" max="100"')}
     ${input('low','Alerta de estoque por tamanho',cfg.low,'number','required min="0" max="100"')}
     ${submit('Salvar controles')}</form>
     <h2>Serviços externos</h2><p>Geração realista, WhatsApp automático, sincronização com Clique Fácil e pagamentos estão desligados.</p>`;
   panel.querySelector('form').onsubmit=e=>{
     e.preventDefault();const d=new FormData(e.target);
     save({...cfg,look:d.has('look'),tryOn:d.has('tryOn'),limit:+d.get('limit'),low:+d.get('low')},'Controles e limites');
   };
 }
 function inventory(){
   panel.innerHTML=heading('Estoque e custos','Saldos de teste por tamanho, compartilhados entre o catálogo fictício e o Studio.')+
    '<label>Pesquisar<input type="search" id="q" placeholder="Nome, marca ou referência"></label><h2>Produtos participantes</h2>'+
    '<div class="sizes" id="filter">'+['Todos','Esgotados','Estoque baixo','Sem custo','Fora do Studio'].map((s,i)=>'<button class="small" data-filter-id="'+i+'" aria-pressed="'+(i===0)+'">'+s+'</button>').join('')+'</div><p role="status" id="found"></p>'+
    items.map(p=>`<div class="line" data-filter="${p.name} ${p.brand} ${p.ref}">${img(p)}<div class="info"><strong>${p.name}</strong><small>${p.ref} · ${p.brand} · ${cash(p.price)}</small></div>
    <small>${stock(p)} un. · ${cfg.hidden.includes(p.id)?'Fora do Studio':'Participa'}</small>${button('Editar','edit',p.id)}</div>`).join('');
   const norm=str=>str.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
   const update=()=>{
     const i=+$('#filter [aria-pressed=true]').dataset.filterId;
     let visible=0;
     panel.querySelectorAll('[data-filter]').forEach((l,k)=>{
       const p=items[k];
       const ok=[true,p.variants.some(v=>!v.stock),p.variants.some(v=>v.stock<=cfg.low),cfg.cost[p.id]==null,cfg.hidden.includes(p.id)][i];
       l.hidden=!ok||!norm(l.dataset.filter).includes(norm($('#q').value.trim()));
       if(!l.hidden)visible++;
     });
     $('#found').textContent=visible+' de '+items.length+' produtos';
   };
   $('#filter').onclick=e=>{
     const btn=e.target.closest('button');if(!btn)return;
     $('#filter [aria-pressed=true]').setAttribute('aria-pressed','false');btn.setAttribute('aria-pressed','true');update();
   };
   $('#q').oninput=update;update();
 }
 function editor(p){
   const saved=(cfg.suppliers??read('suppliers',{}))[p.id]||'';
   modal.innerHTML=`<form><div class="dialog-head row"><h2 id="title">${p.name}</h2>${button('Fechar','close')}</div><div class="pad stack">
   ${check('enabled','Incluir no Studio',!cfg.hidden.includes(p.id))}${check('prior','Priorizar nas sugestões',cfg.priority.includes(p.id))}
   ${input('supplier','Fornecedor fictício',saved,'text','maxlength="50"')}
   ${input('cost','Custo unitário (R$)',cfg.cost[p.id]!=null?cfg.cost[p.id]/100:'','number','min="0" step=".01" max="100000"')}
   <h3>Saldo por tamanho</h3><div class="split">${p.variants.map(v=>input('stock'+v.variant,v.size,v.stock,'number','required min="0" max="9999"')).join('')}</div>
   </div><div class="dialog-foot">${submit('Salvar peça')}</div></form>`;
   modal.showModal();
   modal.querySelector('form').onsubmit=e=>{
     e.preventDefault();const d=new FormData(e.target),next=structuredClone(cfg);
     next.hidden=cfg.hidden.filter(id=>id!==p.id);next.priority=cfg.priority.filter(id=>id!==p.id);
     if(!d.has('enabled'))next.hidden.push(p.id);if(d.has('prior'))next.priority.push(p.id);
     if(!d.get('cost'))delete next.cost[p.id];else next.cost[p.id]=Math.round(+d.get('cost')*100);
     for(const v of p.variants)next.stock[v.variant]=Number(d.get('stock'+v.variant));
     next.suppliers={...(cfg.suppliers??read('suppliers',{})),[p.id]:d.get('supplier').trim()};
     save(next,'Estoque e participação · '+p.name);
   };
 }
 function manual(){
   const group=i=>items.filter(p=>p.slot===i&&!cfg.hidden.includes(p.id)&&stock(p));
   panel.innerHTML=heading('Curadoria','Combine três peças. A seleção ganha prioridade quando houver tamanho, saldo e orçamento suficientes.')+
    `<form class="stack" id="curation"><div class="stack">${labels.slice(0,3).map((name,i)=>`<label>${name}<select name="piece" required>${group(i).map(p=>`<option value="${p.id}">${p.name} · ${p.color}</option>`).join('')}</select></label>`).join('')}</div>
    <div id="selection" aria-live="polite"></div>
    ${submit('Criar combinação')}</form><h2>Looks da equipe</h2>`+
    (cfg.manual.map((ids,i)=>{
      const look=ids.map(id=>items.find(p=>p.id===id)).filter(Boolean);
      const valid=look.length===3 && look.every(p=>stock(p)>0&&!cfg.hidden.includes(p.id));
      return `<div class="line"><div class="info">${look.map(p=>p.name).join(' + ')}<small>${valid?cash(Street.total(look)):'Pausado · confira saldo e participação'}</small></div>${button('Excluir','drop',i)}</div>`;
    }).join('')||'<p>Nenhuma seleção manual.</p>');
   const preview=()=>{
     const chosen=Array.from($('#curation').querySelectorAll('select'),s=>items.find(p=>p.id===+s.value)).filter(Boolean);
     const valid=chosen.length===3;
     $('#curation .primary').disabled=!valid;
     $('#selection').innerHTML=valid?`<div class="pieces">${chosen.map(p=>`<div>${img(p)}<small>${p.color}</small><b>${cash(p.price)}</b></div>`).join('')}</div>
       <div class="row"><b>${cash(Street.total(chosen))}</b><small>${Street.installments(Street.total(chosen))}</small></div>`:
       '<p>Inclua ao menos uma camiseta, uma calça e um tênis com saldo no Studio.</p>'+button('Revisar estoque','inventory');
   };
   $('#curation').onchange=preview;preview();
   panel.querySelector('form').onsubmit=e=>{
     e.preventDefault();const ids=new FormData(e.target).getAll('piece').map(Number);
     if(cfg.manual.some(l=>String(l)===String(ids)))return say('Este look já existe.');
     save({...cfg,manual:[ids,...cfg.manual]},'Nova combinação');
   };
 }
 function campaigns(){
   const state=!cfg.campaign?'Programar campanha':active(cfg)?'Campanha ativa':Date.parse(cfg.end)<=Date.now()?'Campanha encerrada':'Campanha agendada';
   panel.innerHTML=heading(state,'Datas no horário deste dispositivo. Preços recalculados ao consultar o catálogo e conferir o carrinho.')+
   `<form class="stack">${input('campaign','Nome',cfg.campaign,'text','required maxlength="50"')}
   <div class="grid dates">${input('start','Início',cfg.start,'datetime-local','required')}${input('end','Fim',cfg.end,'datetime-local','required')}</div>
   ${input('discount','Desconto (%)',cfg.discount||10,'number','min="1" max="80" required')}
   <h3>Peças em oferta</h3><div class="grid">${items.map(p=>check(String(p.id),p.name,cfg.promo.includes(p.id))).join('')}</div>
   <div id="pricePreview" aria-live="polite"></div>
   ${submit(cfg.campaign?'Salvar campanha':'Programar campanha')}${cfg.campaign?button('Encerrar campanha','stop'):''}</form>`;
   const preview=()=>{
     const data=new FormData(panel.querySelector('form')),discount=Number(data.get('discount'));
     const choices=items.filter(p=>data.has(String(p.id)));
     $('#pricePreview').innerHTML=discount>=1&&discount<=80?choices.map(p=>
       `<div class="line">${img(p)}<div class="info">${p.name}<small>${p.color}</small></div><span><s>${cash(p.original)}</s> · <b>${cash(Math.round(p.original*(100-discount)/100))}</b></span></div>`).join(''):'';
   };
   panel.querySelector('form').oninput=preview;preview();
   panel.querySelector('form').onsubmit=e=>{
     e.preventDefault();const d=new FormData(e.target),promo=items.filter(p=>d.has(String(p.id))).map(p=>p.id);
     if(!promo.length||!d.get('campaign').trim()||d.get('start')>=d.get('end'))return say('Confira o nome, as datas e as peças.');
     if(Date.parse(d.get('end'))<=Date.now())return say('Escolha um término futuro para a campanha.');
     save({...cfg,campaign:d.get('campaign').trim(),start:d.get('start'),end:d.get('end'),discount:+d.get('discount'),promo},'Campanha programada');
   };
 }
 // Nearest reference by foreground color and silhouette. A suggestion, never a published SKU.
 async function signature(file){
   const bmp=await createImageBitmap(file),c=document.createElement('canvas');c.width=c.height=36;
   const ctx=c.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,36,36);ctx.drawImage(bmp,0,0,36,36);bmp.close();
   const a=ctx.getImageData(0,0,36,36).data,vector=[0,0,0,...Array(36).fill(0)];let n=0;
   for(let i=0;i<a.length;i+=4){
     if(Math.abs(a[i]-a[0])+Math.abs(a[i+1]-a[1])+Math.abs(a[i+2]-a[2])<32)continue;
     for(let j=0;j<3;j++)vector[j]+=a[i+j];
     vector[3+Math.floor(i/144)]+=5;n++;
   }
   for(let j=0;j<3;j++)vector[j]/=n||1;
   return vector;
 }
 let samples;
 function drafts(){
   panel.innerHTML=heading('Cadastro por foto','Comparação local com 16 referências. Use apenas fotos de peças isoladas. A imagem não fica salva e o rascunho não é publicado.')+
   `<label>Foto da peça<input type="file" id="upload" accept="image/png,image/jpeg,image/webp"></label>
    <div id="draft" aria-live="polite"></div><h2>Rascunhos locais</h2>`+
    read('drafts',[]).map((d,i)=>`<div class="line"><div class="info"><strong>${esc(d.name)}</strong><small>${esc(d.color)} · ${esc(d.category)} · ${esc(d.description)}</small></div>${button('Excluir','remove',i)}</div>`).join('');
   $('#upload').onchange=async e=>{
     const target=$('#draft'),field=e.currentTarget;
     if(!field.files.length)return;
     target.textContent='Analisando cor e silhueta…';field.disabled=true;
     try{
       const file=await Street.readPhoto(field.files[0]);
       const vec=await signature(file);
       if(!samples){
         samples=[];
         for(const p of items)samples.push({p,s:await signature(await (await fetch(asset(p.img))).blob())});
       }
       const best=samples.map(({p,s})=>({p,d:s.reduce((a,v,i)=>a+(vec[i]-v)**2,0)})).sort((a,b)=>a.d-b.d)[0].p;
       if(!target.isConnected)return;
       target.innerHTML=`<form class="stack"><img alt="Foto selecionada" id="draftpic">
       <small>Sugestão por semelhança visual. Confira antes de salvar.</small>
       ${input('name','Nome',labels[best.slot]+' '+best.color,'text','required maxlength="80"')}${input('color','Cor',best.color,'text','required maxlength="30"')}
       ${input('category','Categoria',labels[best.slot],'text','required maxlength="40"')}
       ${input('description','Descrição',labels[best.slot]+' em tom '+best.color.toLowerCase()+'. Confira as medidas antes de escolher o tamanho.','text','maxlength="250"')}
       ${submit('Salvar rascunho')}</form>`;
       const url=URL.createObjectURL(file);$('#draftpic').onload=()=>URL.revokeObjectURL(url);$('#draftpic').src=url;
       target.querySelector('form').onsubmit=ev=>{
         ev.preventDefault();write('drafts',[Object.fromEntries(new FormData(ev.target)),...read('drafts',[])].slice(0,30));drafts();
       };
     }catch{samples=null;target.textContent='Não foi possível interpretar a imagem. Use JPG, PNG ou WebP de até 10 MB.';}finally{field.disabled=false;field.value='';}
   };
 }
 function history(){
   const entries=read('history',[]);
   panel.innerHTML=heading('Histórico','Até 30 alterações locais. Desfaça da mais recente para a mais antiga.')+
    (entries.map((v,i)=>`<div class="line"><span>${esc(v.reason)}</span><small>${date(v.at)}</small>${i?'':button('Desfazer configuração','undo')}</div>`).join('')||'<p>Nenhuma alteração para desfazer.</p>');
 }
 function show(i){
   $('#toast').textContent='';
   tab=i;cfg=config();items=catalog();
   $('#mobileTab').value=String(i);
   $('#availability').textContent=!cfg.look?'Studio pausado':cfg.tryOn?'Provador ativo':'Provador pausado';
   $('#availability').classList.toggle('paused', !cfg.look || !cfg.tryOn);
   $('#tabs').innerHTML=tabs.map((t,k)=>`<button data-action="tab" data-id="${k}" aria-pressed="${k===i}"><svg aria-hidden="true"><use href="${sprite}#${icons[k]}"/></svg>${t}</button>`).join('');
   [summary,controls,inventory,manual,campaigns,drafts,history][tab]();
   const selected=$('#tabs [aria-pressed=true]'),rail=$('#tabs');
   rail.scrollLeft=selected.offsetLeft - (rail.clientWidth-selected.offsetWidth)/2;
 }
 root.addEventListener('click',e=>{
   const btn=e.target.closest('[data-action]');if(!btn)return;
   const a=btn.dataset.action,id=Number(btn.dataset.id);
   if(a==='tab'){show(id);$('#tabs [aria-pressed=true]').focus({preventScroll:true});}
   if(a==='period'){period=id;summary();}
   if(a==='report')exportStats();
   if(a==='zeros'||a==='missing'){show(2);$('[data-filter-id="'+(a==='zeros'?1:3)+'"]').click();window.scrollTo(0,0);}
   if(a==='inventory'){show(2);window.scrollTo(0,0);}
   if(a==='edit')editor(items.find(p=>p.id===id));
   if(a==='close')modal.close();
   if(a==='stop')save({...cfg,campaign:'',promo:[],discount:0,start:'',end:''},'Campanha encerrada');
   if(a==='drop')save({...cfg,manual:cfg.manual.filter((l,i)=>i!==id)},'Combinação removida');
   if(a==='remove'){write('drafts',read('drafts',[]).filter((d,i)=>i!==id));drafts();}
   if(a==='undo')save(read('history',[])[0]?.before,'',true);
 });
 this.openSection=(i=0,id)=>{
   if(modal.open)return;
   show(i);
   if(id && items.some(p=>p.id===id))editor(items.find(p=>p.id===id));
 };
 this.refresh=()=>{
   if(modal.open || ![0,6].includes(tab))return;
   show(tab);
 };
 if(!this.closest('[hidden]'))show(0);
 }
}
customElements.define('studio-admin',StudioAdmin);
