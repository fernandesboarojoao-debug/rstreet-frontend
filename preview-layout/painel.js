import './gestao.js';
import './preview-sandbox.js';

const $=s=>document.querySelector(s);
const {cash,read,config,catalog}=Street;
const admin=$('studio-admin');
const sections={dashboard:'Dashboard',produtos:'Produtos',studio:'R Street Studio',pedidos:'Pedidos'};
const products=()=>RStreetPreview.catalog();
const sales=()=>read('events',[]).filter(e=>e.type==='simulated');
const money=value=>cash(Number(value)||0);
const norm=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const edit=id=>'<button type="button" data-product="'+id+'">Editar no Studio</button>';

function dashboard(){
  const cfg=config(),all=products(),available=catalog().filter(p=>!cfg.hidden.includes(p.id)),
    low=available.filter(p=>p.variants.some(v=>v.stock<=cfg.low));
  const stats=[['Produtos',all.length,'produtos'],['No Studio',available.length,'studio'],['Pedidos simulados',sales().length,'pedidos']];
  $('#tab-dashboard').innerHTML=`
    <div class="stats">${stats.map(([name,n,route])=>`<a href="#${route}">${name}<strong>${n}</strong></a>`).join('')}</div>
    <div class="row"><div><h2>R Street Studio</h2><small>${!cfg.look?'Em pausa':cfg.tryOn?'Looks e provador ativos':'Apenas looks ativos'}</small></div>
    <a class="primary" href="#studio">Gerenciar Studio</a></div>
    <h2>Estoque para revisar</h2><p>Até ${cfg.low} un. por tamanho nas peças do Studio</p>
    ${low.sort((a,b)=>Math.min(...a.variants.map(v=>v.stock))-Math.min(...b.variants.map(v=>v.stock))).map(p=>
     `<div class="row"><img src="${p.img}" alt=""><div><b>${p.name}</b><small>${p.variants.filter(v=>v.stock<=cfg.low).map(v=>v.size+': '+v.stock).join(' · ')}</small></div>${edit(p.id)}</div>`).join('')||'<p>Estoque acima do limite de alerta.</p>'}`;
}

function list(){
  const cfg=config(),q=norm($('#query').value.trim()),rows=products().filter(p=>norm([p.nome,p.marca,p.referencia].join(' ')).includes(q));
  $('#found').textContent=rows.length+' de '+products().length+' produtos';
  $('#rows').innerHTML=rows.map(p=>`
    <div class="row"><img src="${p.imagem_url}" loading="lazy" alt="">
      <div><b>${p.nome}</b><small>${p.referencia} · ${p.marca} · ${p.estoque} un.</small>
      <small>${money(Math.round(p.preco*100))} · ${p.id<1000?'Somente catálogo':cfg.hidden.includes(p.id)?'Fora do Studio':'No Studio'}</small></div>
      ${p.id<1000?`<a class="btn" href="produto.html?id=${p.id}">Ver produto</a>`:edit(p.id)}
    </div>`).join('');
}

function orders(){
  const all=catalog(),rows=sales().reverse();
  $('#tab-pedidos').innerHTML='<h2>Simulações do Studio</h2><p>Apenas looks completos. Nenhuma cobrança ou reserva de estoque.</p>'+
    (rows.map(e=>`<div class="row"><div><b>${new Date(e.at).toLocaleString('pt-BR')}</b>
    <small>${e.ids.map(id=>all.find(p=>p.id===id)?.name||'Peça').join(' + ')}</small></div>
    <strong>${money(e.value)}</strong></div>`).join('')||'<p>Nenhuma simulação concluída.</p>');
}

function route(){
  const hash=location.hash.slice(1),name=Object.hasOwn(sections,hash)?hash:'dashboard';
  const id=pending;pending=null;
  for(const key of Object.keys(sections)){
    $('#tab-'+key).hidden=key!==name;
    const link=$('nav a[href="#'+key+'"]');
    if(key===name)link.setAttribute('aria-current','page');else link.removeAttribute('aria-current');
  }
  $('#topbarTitle').textContent=sections[name];
  document.title=sections[name]+' | Admin de teste';
  $('#topbarTitle').focus({preventScroll:true});
  window.scrollTo(0,0);
  $('nav a[aria-current]').scrollIntoView({inline:'nearest',block:'nearest'});
  if(name==='studio')admin.openSection(id?2:0,id);
  if(name==='dashboard')dashboard();
  if(name==='produtos')list();
  if(name==='pedidos')orders();
}

let pending=null;
$('#query').oninput=list;
document.addEventListener('click',e=>{
  const button=e.target.closest('[data-product]');
  if(!button)return;
  pending=Number(button.dataset.product);
  location.hash='studio';
});
window.addEventListener('hashchange',route);
window.addEventListener('storage',e=>{
  if(!['studio:events','studio:settings','studio:history'].includes(e.key))return;
  if(!$('#tab-studio').hidden)admin.refresh();
  if(!$('#tab-dashboard').hidden)dashboard();
  if(!$('#tab-produtos').hidden)list();
  if(!$('#tab-pedidos').hidden)orders();
});
window.addEventListener('pageshow',event=>{
  if(event.persisted && !$('#tab-studio').hidden)admin.refresh();
});
route();
