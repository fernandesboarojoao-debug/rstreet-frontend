(() => {
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
  const brl=n=>(n/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
  const qty=p=>p.variants.reduce((n,v)=>n+v.stock,0);
  const date=t=>new Date(t).toLocaleString('pt-BR');
  const img=p=>`<img loading="lazy" alt="" src="${esc(p.img)}">`;
  const name=p=>esc(p.name+' · '+p.color);
  const check=(id,label,on)=>`<label><input type="checkbox" id="${id}" ${on?'checked':''}> ${label}</label>`;
  const button=(act,title,id='')=>`<button type="button" data-act="${act}" data-id="${id}">${title}</button>`;
  const sections=['Resumo','Controles','Peças','Curadoria','Histórico'];

  class StudioAdmin extends HTMLElement {
    constructor(){
      super();
      this.root=this.attachShadow({mode:'open'});
      this.tab=0;
      this.root.innerHTML=`<link rel="stylesheet" href="studio-admin.css">
        <div class="actions"><span id="state"></span><div>${button('reload','Atualizar')}${button('save','Salvar alterações')}</div></div>
        <div role="status" id="notice"></div>
        <div id="sections"></div><section></section>`;
      this.root.addEventListener('click',e=>this.handle(e));
      this.root.addEventListener('input',e=>this.input(e.target));
      this.root.addEventListener('change',e=>{if(e.target.matches('select'))this.preview();});
      window.addEventListener('beforeunload',e=>{if(this.dirty){e.preventDefault();e.returnValue='';}});
    }
    $(s){return this.root.querySelector(s);}
    say(message){this.$('#notice').textContent=message;}
    async open(save=false){
      if(this.busy || (!save&&this.dirty) || this.closest('[inert]'))return;
      const token=getAdminToken();
      if(!token)return;
      this.busy=true;
      this.setAttribute('aria-busy','true');
      this.$('section').inert=true;
      this.say(save?'Salvando…':'Conferindo dados da loja…');
      try{
        const res=await fetch(BACKEND_BASE+'/studio/admin',{
          method:save?'PUT':'GET',cache:'no-store',headers:authHeaders({'Content-Type':'application/json'}),
          body:save?JSON.stringify({revision:this.data.revision,settings:this.cfg}):undefined,
          signal:AbortSignal.timeout(30000)
        });
        if(token!==getAdminToken())return;
        checkAdminSessionResponse(res,token);
        if(!res.ok){
          if(res.status===409)return this.say('Outra aba salvou antes. Nada foi sobrescrito. Atualize e revise.');
          if(res.status===400)return this.say('Confira as peças, os custos e os limites antes de salvar.');
          throw Error();
        }
        const row=await res.json();
        if(token!==getAdminToken())return;
        this.data=save?{...this.data,...row}:row;
        this.resetDraft(this.data.settings);
        this.dirty=false;
        this.show();
        this.say(save?'Configurações salvas no banco.':'');
      }catch{
        this.say(save?'Sem confirmação do salvamento. Atualize para conferir antes de repetir.':'Não foi possível consultar o Studio. Clique em Atualizar.');
      }finally{
        this.busy=false;this.removeAttribute('aria-busy');this.$('section').inert=false;
      }
    }
    resetDraft(cfg){
      const byId=new Map(this.data.items.map(p=>[p.id,p]));
      this.cfg={...structuredClone(cfg),hidden:cfg.hidden.filter(id=>byId.has(id)),
        priority:cfg.priority.filter(id=>byId.has(id)),
        cost:Object.fromEntries(Object.entries(cfg.cost||{}).filter(([id])=>byId.has(+id))),
        manual:cfg.manual.filter(ids=>ids.every((id,i)=>byId.get(id)?.slot===i))};
    }
    changed(){
      this.dirty=true;
      this.say('Alterações ainda não salvas.');
      this.status();
    }
    status(){
      this.$('#state').textContent=(this.cfg.look?'Looks habilitados':'Looks pausados')+(this.dirty?' · Rascunho':' · v'+this.data.revision);
      this.$('[data-act=save]').disabled=!this.dirty;
    }
    show(){
      const {items,history,updated_at}=this.data,c=this.cfg;
      this.status();
      this.$('#sections').innerHTML=sections.map((s,i)=>`<button type="button" data-act="tab" data-id="${i}" aria-pressed="${this.tab===i}">${s}</button>`).join('');
      const live=items.filter(p=>!c.hidden.includes(p.id)&&qty(p)>0);
      const group=i=>live.filter(p=>p.slot===i);
      const panel=this.$('section');
      if(this.tab===0){
        const stats=[['Cores disponíveis',live.length],['Looks da equipe',c.manual.length],['Em alerta',live.filter(p=>p.variants.some(v=>v.stock<=c.low)).length]];
        panel.innerHTML=`<h2>Visão geral</h2><p>Última atualização: ${date(updated_at)}</p>
          <div class="stats">${stats.map(([k,n])=>`<div>${k}<strong>${n}</strong></div>`).join('')}</div>
          <h3>Seleção disponível</h3>${['Parte de cima','Parte de baixo','Calçados','Acessórios'].map((label,i)=>`<div class="row"><b>${label}</b><span>${group(i).length} opções</span></div>`).join('')}
          ${[0,1,2].some(i=>!group(i).length)?'<p role="alert">Faltam peças disponíveis para montar um look completo.</p>':''}
          <p>O Studio acompanha os preços, as fotos e o estoque das variações ativas. A manutenção da loja tem prioridade sobre estes controles.</p>
          ${button('products','Gerenciar produtos')} ${button('themes','Campanhas da loja')}`;
      }
      if(this.tab===1)panel.innerHTML=`<h2>Configurações</h2>
        ${check('look','Monte seu look',c.look)}${check('tryOn','Provador local',c.tryOn)}
        <p>O provador depende da montagem de looks. As fotos são processadas no aparelho, sem serviço pago.</p>
        <label>Provas por navegador por dia<input id="limit" type="number" min="1" max="100" required value="${c.limit}"></label>
        <label>Alerta por tamanho (unidades)<input id="low" type="number" min="0" max="100" required value="${c.low}"></label>`;
      if(this.tab===2)panel.innerHTML=`<h2>Peças e cores</h2><label>Pesquisar<input type="search" id="q" placeholder="Nome, cor, referência ou marca"></label>`+
        (items.map(p=>`<div class="row item" data-piece="${p.id}">${img(p)}<div class="info"><b>${name(p)}</b>
        <p>${esc(p.brand)} · ${esc(p.ref)} · ${qty(p)} un.</p>
        <small>${p.variants.map(v=>esc(v.size)+': '+v.stock+' · '+brl(v.price)).join(' / ')}</small></div>
        <div>${check('enabled'+p.id,'Participa',!c.hidden.includes(p.id))}${check('priority'+p.id,'Priorizar',c.priority.includes(p.id))}</div>
        <label>Custo (R$)<input class="cost" type="number" min="0" max="100000" step=".01" value="${c.cost[p.id]==null?'':c.cost[p.id]/100}"></label></div>`).join('')||'<p>Nenhuma peça elegível com variações e foto.</p>');
      if(this.tab===3){
        panel.innerHTML=`<h2>Montar look</h2><div class="look">${['Parte de cima','Parte de baixo','Calçado'].map((label,i)=>`<label>${label}<select>${group(i).map(p=>`<option value="${p.id}">${name(p)}</option>`).join('')}</select></label>`).join('')}</div>
          <div id="selection"></div>${button('add','Incluir combinação')}<h3>Looks da equipe</h3>`+
          (c.manual.map((ids,i)=>`<div class="row"><div class="info">${ids.map(id=>name(items.find(p=>p.id===id))).join(' + ')}${ids.every(id=>live.some(p=>p.id===id))?'':' · Pausado'}</div>${button('drop','Remover',i)}</div>`).join('')||'<p>Ainda não há looks da equipe.</p>');
        this.preview();
      }
      if(this.tab===4)panel.innerHTML='<h2>Versões anteriores</h2><p>Restaurar prepara um rascunho. Confira antes de salvar. Preços e estoque não são alterados.</p>'+
        (history.map((v,i)=>`<div class="row"><b>${date(v.at)}</b>${button('restore','Restaurar',i)}</div>`).join('')||'<p>Nenhuma versão anterior.</p>');
    }
    preview(){
      const items=Array.from(this.root.querySelectorAll('select'),s=>this.data.items.find(p=>p.id===+s.value)).filter(Boolean);
      this.chosen=items.map(p=>p.id);
      this.$('[data-act=add]').disabled=items.length!==3;
      this.$('#selection').innerHTML=items.length!==3?'<p>Selecione peças com saldo em todas as categorias.</p>':
        '<div class="look">'+items.map(img).join('')+'</div><p>A partir de '+brl(items.reduce((n,p)=>n+Math.min(...p.variants.filter(v=>v.stock>0).map(v=>v.price)),0))+'</p>';
    }
    input(el){
      const c=this.cfg,id=el.id;
      if(id==='q'){
        const norm=v=>v.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
        this.root.querySelectorAll('.item').forEach(r=>r.hidden=!norm(r.textContent).includes(norm(el.value)));
        return;
      }
      if(el.matches('select'))return;
      if(!el.validity.valid){el.reportValidity();return;}
      if(['look','tryOn'].includes(id))c[id]=el.checked;
      else if(['limit','low'].includes(id))c[id]=el.valueAsNumber;
      else {
        const key=+el.closest('[data-piece]').dataset.piece;
        if(el.classList.contains('cost')){
          if(!el.value)delete c.cost[key];else c.cost[key]=Math.round(el.valueAsNumber*100);
        }else{
          const enabled=this.$('#enabled'+key), priority=this.$('#priority'+key);
          if(!enabled.checked)priority.checked=false;
          c.hidden=c.hidden.filter(v=>v!==key);c.priority=c.priority.filter(v=>v!==key);
          if(!enabled.checked)c.hidden.push(key);else if(priority.checked)c.priority.push(key);
        }
      }
      this.changed();
    }
    handle(e){
      const b=e.target.closest('button');
      if(!b||this.busy)return;
      const {act,id}=b.dataset;
      if(act==='reload'){
        if(this.dirty&&!confirm('Descartar o rascunho e atualizar?'))return;
        this.dirty=false;return this.open();
      }
      if(!this.data)return;
      const invalid=this.$('input:invalid');
      if(invalid){invalid.closest('.item')?.removeAttribute('hidden');return invalid.reportValidity();}
      if(act==='save')return this.open(true);
      if(act==='products'||act==='themes')return showTab(act==='products'?'produtos':'temas');
      if(act==='tab')this.tab=+id;
      if(act==='add'){
        if(this.cfg.manual.length>=30)return this.say('Limite de 30 combinações.');
        if(this.cfg.manual.some(l=>String(l)===String(this.chosen)))return this.say('Este look já existe.');
        this.cfg.manual.unshift(this.chosen);this.changed();
      }
      if(act==='drop'){this.cfg.manual.splice(+id,1);this.changed();}
      if(act==='restore'){this.resetDraft(this.data.history[+id].settings);this.tab=0;this.changed();}
      this.show();
    }
  }
  customElements.define('studio-admin',StudioAdmin);
})();
