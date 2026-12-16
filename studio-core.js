(() => {
  const labels=['Parte de cima','Parte de baixo','Calçado','Acessório'];
  const sizes=[[],[],[],['UN']];
  const defaults={look:false,tryOn:false,hidden:[],manual:[],priority:[],limit:5,items:[]};
  let data=defaults;
  const config=()=>data;
  const catalog=()=>data.items;
  const active=()=>false;
  const endpoint='https://rstreet-backend.onrender.com/api/studio';
  async function fetchLive(){
    const res=await fetch(endpoint,{cache:'no-store',signal:AbortSignal.timeout(18000)});
    if(!res.ok)throw Error('Não foi possível conferir o estoque. Tente de novo.');
    const row=await res.json();
    if(!row.look)return defaults;
    const items=row.items.map(p=>({...p,tags:tags(p),price:p.variants[0].price}));
    return {...defaults,...row,items};
  }
  function tags(p){
    const words=(p.category+' '+p.name+' '+p.color).toLowerCase();
    const tags=['casual','básico'];
    if(/chinelo|bermuda|regata/.test(words))tags.push('praia','churrasco');
    if(/social|polo|sarja|couro|chino|camisa /.test(words))tags.push('trabalho','social','elegante','festas');
    if(/jeans|cargo|oversized|tenis|skate/.test(words))tags.push('streetwear','noite');
    if(/dry|dri-fit|corrida|treino|regata/.test(words))tags.push('esportivo');
    if(/branc|areia|creme|off.white/.test(words))tags.push('réveillon');
    if(/verde|vermelh|vinho/.test(words))tags.push('natal');
    return tags;
  }
  async function init(){
    data=await fetchLive();
    for(const p of data.items)for(const v of p.variants)if(v.stock>0&&!sizes[p.slot].includes(v.size))sizes[p.slot].push(v.size);
    for(const [i,list] of sizes.entries()){
      list.sort((a,b)=>a.localeCompare(b,'pt-BR',{numeric:true}));
      if(!list.includes(pref.sizes[i]))pref.sizes[i]=list[0]||'UN';
    }
  }
  const occasions=['Casual','Trabalho','Festas','Praia','Churrasco','Natal','Réveillon','Noite','Outra'];
  const styles=['Casual','Streetwear','Básico','Esportivo','Social','Elegante'];
  const pref={occasion:'Casual',style:'Casual',sizes:['M','40','41','UN'],budget:0,colors:[],brands:[]};
  function read(key, fallback){
    try { return JSON.parse(localStorage.getItem('rs-live-studio:'+key)) ?? fallback; }
    catch { return fallback; }
  }
  function write(key,v){ localStorage.setItem('rs-live-studio:'+key,JSON.stringify(v)); }
  const cash=n=>(n/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
  function installments(n){
    const count=[0,0,8000,12000,18000,25000,30000].findLastIndex(m=>n>=m);
    return count>1?'Até '+count+'x de '+cash(Math.round(n/count))+' sem juros':'À vista';
  }
  const total=items=>items.reduce((n,p)=>n+p.price,0);
  function cart(){
    const rows=JSON.parse(localStorage.getItem('rstreet_cart')||'[]');
    if(!Array.isArray(rows)||rows.some(l=>!Number.isInteger(l.qty)||l.qty<=0))throw Error('Confira o carrinho antes de continuar.');
    return rows;
  }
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
  function track(type,items){
    if(type==='cart')for(const p of items)window.RStreetTrack?.addToCart?.({id:p.productId,nome:p.name,marca:p.brand,preco:p.price/100,cor:p.color,tamanho:p.size,qty:1});
  }
  async function buy(items){
    const save=async()=>{
      const cfg=await fetchLive(),all=cfg.items,lines=cart();
      if(!items.length||!cfg.look)throw Error('A montagem está pausada.');
      for(const chosen of items){
        const p=all.find(x=>x.id===chosen.id);
        const v=p?.variants.find(x=>x.variant===chosen.variant&&x.size===chosen.size);
        if(!v||p.productId!==chosen.productId||p.color!==chosen.color||v.price!==chosen.price||cfg.hidden.includes(p.id))throw Error('A seleção mudou. Atualize o look e confira os preços.');
        const existing=lines.filter(l=>Number(l.produto_variante_id)===v.variant);
        if(existing.some(l=>l.tamanho!==v.size||l.cor!==p.color||Math.round(l.preco*100)!==v.price))throw Error('Confira os preços e tamanhos no carrinho.');
        if(existing.reduce((s,l)=>s+Number(l.qty),0)+1>v.stock)throw Error(p.name+': limite de estoque. Troque a peça ou confira o carrinho.');
        if(existing.length) existing[0].qty++;
        else lines.push({id:p.productId,produto_variante_id:v.variant,nome:p.name,marca:p.brand,preco:v.price/100,
          cor:p.color,tamanho:v.size,referencia:p.ref,imagem:v.img,qty:1,estoque:v.stock});
      }
      localStorage.setItem('rstreet_cart',JSON.stringify(lines));
      try{track('cart',items);}catch{}
    };
    if(navigator.locks)return navigator.locks.request('rstreet-checkout-cart',save);
    return save();
  }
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
  window.Street={init,catalog,options,suggest,cheapest,read,write,config,active,cash,installments,pref,labels,sizes,occasions,styles,cart,total,track,buy,readPhoto};
})();
