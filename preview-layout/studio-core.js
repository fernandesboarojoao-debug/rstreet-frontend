// Data and rules for the isolated demonstration only. No production client.
(() => {
  const base = [
    [38,0,'Camiseta Essential','Ogochi','Verde oliva',11990,'casual básico churrasco praia'],
    [44,0,'Camiseta Regular','Ogochi','Preto',9990,'básico trabalho social elegante noite festas'],
    [43,0,'Camiseta Bordô','Ogochi','Vinho',12990,'natal elegante festas casual'],
    [41,0,'Camiseta Classic','Ogochi','Marinho',8990,'trabalho social básico elegante'],
    [31,0,'Camiseta Wolf','Acostamento','Verde oliva',13990,'streetwear esportivo churrasco'],
    [30,0,'Camiseta Wolf Black','Acostamento','Preto',15990,'streetwear esportivo festas noite'],
    [21,0,'Camiseta Fresh','Acostamento','Sálvia',9490,'réveillon praia casual'],
    [28,0,'Camiseta Riviera','Acostamento','Marinho',14990,'trabalho casual'],
    [39,1,'Calça Chino','Ogochi','Areia',18990,'casual trabalho social elegante réveillon praia churrasco natal'],
    [37,1,'Jeans Slim','Ogochi','Preto',16990,'streetwear esportivo básico festas noite natal'],
    [45,2,'Tênis Court','Ogochi','Branco',20990,'streetwear casual esportivo réveillon festas'],
    [2,2,'Tênis Urban','Freeway','Creme',23990,'trabalho social elegante praia churrasco natal'],
    [1,2,'Tênis Downtown','Freeway','Preto',19990,'noite social festas básico streetwear'],
    [0,2,'Tênis Low','Freeway','Cinza',16990,'esportivo básico trabalho'],
    [4,3,'Carteira Slim','Freeway','Café',7990,'casual trabalho elegante churrasco'],
    [3,3,'Carteira Classic','Freeway','Preto',6990,'streetwear básico esportivo festas']
  ];
  const sizes=[['P','M','G','GG'],['36','38','40','42','44','46'],['37','38','39','40','41','42','43','44'],['UN']];
  const labels=['Camiseta','Calça','Tênis','Carteira'];
  const occasions=['Casual','Trabalho','Festas','Praia','Churrasco','Natal','Réveillon','Noite','Outra'];
  const styles=['Casual','Streetwear','Básico','Esportivo','Social','Elegante'];
  const defaults={look:true,tryOn:true,limit:5,hidden:[],manual:[],campaign:'',start:'',end:'',discount:0,promo:[],stock:{},cost:{},priority:[],low:2};
  const pref={occasion:'Casual',style:'Casual',sizes:['M','40','41','UN'],budget:0,colors:[],brands:[]};
  function read(key, fallback){
    try { return JSON.parse(localStorage.getItem('studio:'+key)) ?? fallback; }
    catch { return fallback; }
  }
  function write(key,v){ localStorage.setItem('studio:'+key,JSON.stringify(v)); }
  const config=()=>({...structuredClone(defaults),...read('settings',{})});
  const cash=n=>(n/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
  function installments(n){
    const count=[0,0,8000,12000,18000,25000,30000].findLastIndex(m=>n>=m);
    return count>1?'Até '+count+'x de '+cash(Math.round(n/count))+' sem juros':'À vista';
  }
  function active(cfg,now=new Date()){
    return Boolean(cfg.campaign && (!cfg.start||now>=new Date(cfg.start)) && (!cfg.end||now<new Date(cfg.end)));
  }
  // Refresh only at a campaign boundary or a settings change in a different tab.
  let boundaryTimer;
  function scheduleCampaign(){
    clearTimeout(boundaryTimer);
    const cfg=config();
    if(!cfg.campaign)return;
    const now=Date.now();
    const next=[cfg.start,cfg.end].map(t=>Date.parse(t)).find(t=>t>now);
    if(next)boundaryTimer=setTimeout(notifyCatalog,Math.min(next-now+25,2147483647));
  }
  function notifyCatalog(){
    scheduleCampaign();
    dispatchEvent(new Event('studio:catalogchange'));
  }
  addEventListener('storage',e=>{if(e.key==='studio:settings')notifyCatalog();});
  addEventListener('studio:saved',scheduleCampaign);
  scheduleCampaign();
  function catalog(cfg=config(),now=new Date()){
    return base.map(([photo,slot,name,brand,color,original,tags])=>{
      const id=1000+photo, img='garment'+photo+(photo<5?'.jpg':'.webp');
      const price=active(cfg,now)&&cfg.promo.includes(id)? Math.round(original*(100-cfg.discount)/100):original;
      const variants=sizes[slot].map((size,i)=>{
        const variant=id*100+i+1;
        return {variant,size,stock:cfg.stock[variant]??(photo===31&&size==='GG'?0:2+(photo+i)%5)};
      });
      return {id,slot,name,brand,color,original,price,tags,img,variants,ref:'LAB-'+photo};
    });
  }
  function fixtures(){
    const products=[],variants=[];
    for(const p of catalog()){
      const url=location.origin+'/'+p.img;
      products.push({id:p.id,nome:p.name,marca:p.brand,ativo:true,categoria:labels[p.slot],preco:p.price/100,
        preco_antigo:p.original>p.price?p.original/100:null,estoque:p.variants.reduce((s,v)=>s+v.stock,0),
        tamanhos:p.variants.map(v=>v.size),referencia:p.ref,imagem_url:url,imagens:[url],descricao:'Peça fictícia da seleção Studio. Foto ilustrativa. Sem oferta ou venda real.',criado_em:'2026-12-02T12:00:00Z'});
      for(const v of p.variants) variants.push({id:v.variant,ativo:true,produto_id:p.id,cor:p.color,tamanho:v.size,
        estoque:v.stock,preco:p.price/100,imagem_url:url,imagens:[url],ordem:0});
    }
    return {products,variants};
  }
  const total=items=>items.reduce((n,p)=>n+p.price,0);
  const cart=()=>JSON.parse(localStorage.getItem('rstreet_cart')||'[]');
  function options(prefs,cfg=config(),inCart=cart()){
    return catalog(cfg).filter(p=>!cfg.hidden.includes(p.id)).map(p=>{
      const v=p.variants.find(v=>v.size===prefs.sizes[p.slot]);
      if(!v)return null;
      const remaining=v.stock-inCart.filter(l=>Number(l.produto_variante_id)===v.variant).reduce((n,l)=>n+Number(l.qty),0);
      const score=(p.tags.includes(prefs.occasion.toLowerCase())?4:0)+(p.tags.includes(prefs.style.toLowerCase())?3:0)
        +(prefs.colors.includes(p.color)?12:0)+(prefs.brands.includes(p.brand)?8:0)+(cfg.priority.includes(p.id)?5:0);
      return remaining>0?{...p,...v,remaining,score}:null;
    }).filter(Boolean);
  }
  function combinations(prefs,pin,cfg,inCart){
    const all=options(prefs,cfg,inCart);
    const fixed=Array.isArray(pin)?pin:pin?[pin]:[];
    const known=fixed.map(id=>all.find(p=>p.id===id));
    if(known.some(p=>!p))return [];
    const slot=i=>all.filter(p=>p.slot===i&&known.every(k=>k.slot!==i||k.id===p.id));
    const choices=[];
    for(const top of slot(0))for(const bottom of slot(1))for(const shoe of slot(2)){
      const look=[top,bottom,shoe];
      const extra=known.find(p=>p.slot===3);
      if(extra)look.push(extra);
      if(prefs.budget && total(look)>prefs.budget)continue;
      const manual=cfg.manual.some(ids=>ids.every((id,i)=>look[i]?.id===id));
      const contrast=top.color===bottom.color?-2:1;
      const harmony=(bottom.color==='Areia'&&['Creme','Branco'].includes(shoe.color))||bottom.color===shoe.color;
      choices.push({look,score:look.reduce((n,p)=>n+p.score,0)+contrast+(harmony?2:0)+(manual?24:0)});
    }
    return choices;
  }
  function cheapest(prefs,pin,cfg=config(),inCart=cart()){
    const choices=combinations({...prefs,budget:0},pin,cfg,inCart);
    return choices.sort((a,b)=>total(a.look)-total(b.look)||b.score-a.score)[0]?.look;
  }
  function suggest(prefs,pin,cfg=config(),inCart=cart(),skip=[]){
    const choices=combinations(prefs,pin,cfg,inCart).filter(c=>!skip.includes(c.look.map(p=>p.variant).join('.')));
    const picked=[];
    while(choices.length && picked.length<3){
      const rank=c=>c.score-picked.reduce((n,l)=>n+c.look.reduce((s,p,i)=>s+(l[i].id===p.id?[7,3,5,0][i]:0),0),0);
      choices.sort((a,b)=>rank(b)-rank(a));
      picked.push(choices.shift().look);
    }
    return picked;
  }
  function track(type,items=[],meta={}){
    try{write('events',[...read('events',[]).slice(-499),{type,at:Date.now(),ids:items.map(p=>p.id),value:total(items),...meta}]);}catch{}
  }
  async function buy(items){
    const save=()=>{
      const cfg=config(), all=catalog(cfg), lines=cart();
      if(!items.length||!cfg.look)throw Error('A montagem está pausada.');
      for(const chosen of items){
        const p=all.find(x=>x.id===chosen.id);
        const v=p?.variants.find(x=>x.variant===chosen.variant&&x.size===chosen.size);
        if(!v||p.price!==chosen.price||cfg.hidden.includes(p.id))throw Error('A seleção mudou. Atualize o look e confira os preços.');
        const existing=lines.filter(l=>Number(l.produto_variante_id)===v.variant);
        if(existing.some(l=>l.tamanho!==v.size||l.cor!==p.color||Math.round(l.preco*100)!==p.price))throw Error('Confira os preços e tamanhos no carrinho.');
        if(existing.reduce((s,l)=>s+Number(l.qty),0)+1>v.stock)throw Error(p.name+': limite de estoque. Troque a peça ou confira o carrinho.');
        if(existing.length) existing[0].qty++;
        else lines.push({id:p.id,produto_variante_id:v.variant,nome:p.name,marca:p.brand,preco:p.price/100,
          cor:p.color,tamanho:v.size,referencia:p.ref,imagem:location.origin+'/'+p.img,qty:1,estoque:v.stock});
      }
      localStorage.setItem('rstreet_cart',JSON.stringify(lines));
      const at=Date.now();
      track('cart',items,{at});
      try{write('intent',{at,variants:items.map(i=>i.variant)});}catch{}
    };
    if(navigator.locks)return navigator.locks.request('rstreet-checkout-cart',save);
    save();
  }
  function simulate(){
    const intent=read('intent',null),all=catalog(),lines=cart();
    if(!intent||!lines.length)return false;
    const items=[];
    for(const id of intent.variants){
      const line=lines.find(l=>l.produto_variante_id===id&&l.qty>0);
      const p=all.find(x=>x.id===line?.id);
      const v=p?.variants.find(v=>v.variant===id);
      if(!line||!v||v.stock<line.qty||Math.round(line.preco*100)!==p.price||v.size!==line.tamanho||p.color!==line.cor)return false;
      items.push(p);
    }
    const cfg=config(),costs=items.map(p=>cfg.cost[p.id]);
    if(read('events',[]).some(e=>e.order===intent.at))return false;
    track('simulated',items,{order:intent.at,points:Math.floor(total(items)/100),cost:costs.every(Number.isFinite)?costs.reduce((s,n)=>s+n,0):null});
    write('intent',null);
    return true;
  }
  addEventListener('error',e=>track('error',[],{page:location.pathname.split('/').pop().slice(0,35),line:Number(e.lineno)||0}));
  addEventListener('unhandledrejection',()=>track('error'));
  // Some mobile pickers return an empty MIME type. Never trust the extension alone.
  async function readPhoto(file){
    if(!file||file.size<12||file.size>10485760)throw Error('Arquivo inválido');
    const bytes=new Uint8Array(await file.slice(0,16).arrayBuffer());
    const starts=(...n)=>n.every((b,i)=>bytes[i]===b);
    let type;
    if(starts(255,216,255))type='image/jpeg';
    else if(starts(137,80,78,71,13,10,26,10))type='image/png';
    else if(starts(82,73,70,70)&&String.fromCharCode(...bytes.slice(8,12))==='WEBP')type='image/webp';
    if(!type)throw Error('Formato inválido');
    return file.slice(0,file.size,type);
  }
  window.Street={catalog,fixtures,options,suggest,cheapest,read,write,config,active,cash,installments,pref,labels,sizes,occasions,styles,cart,total,track,buy,simulate,readPhoto};
})();
