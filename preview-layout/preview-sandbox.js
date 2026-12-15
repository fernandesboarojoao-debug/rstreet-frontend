(() => {
 'use strict';
 const nativeFetch=window.fetch.bind(window),origin=location.origin;
 const brands=['Acostamento','Aeropostale','TXC','Ogochi','Freeway','Nike','VLCS','Ogochi'];
 // Product, variant and photo stay together, including in the home and campaign links.
 const photos = n => origin+'/garment'+n+(n<5?'.jpg':'.webp');
 const shirts=['M','G'];
 const selection=[
   ['Camiseta básica','Camiseta',79.9,shirts,[['Preto',44],['Vinho',43],['Marinho',41]]],
   ['Camiseta casual','Camiseta',119.9,shirts,[['Branco','preview-shirt.jpg'],['Preto','preview-shirt-alt.jpg']]],
   ['Camiseta urbana','Camiseta',159.9,shirts,[['Sálvia',21]]],
   ['Calça de sarja','Calça',199.9,['40','42'],[['Areia',39],['Preto',37]]],
   ['Tênis casual Freeway','Tênis',269.9,['39','40','41'],[['Preto',1],['Cinza',0],['Creme',2]]],
   ['Camiseta esportiva','Camiseta',319.9,shirts,[['Marinho',28]]],
   ['Camiseta regular','Camiseta',159.9,shirts,[['Verde oliva',38]]],
   ['Carteira de couro','Carteira',99.9,['UN'],[['Preto',3],['Café',4]]]
 ];
 const products=[],variants=[];
 selection.forEach(([nome,categoria,preco,tamanhos,colors],i)=>{
   const id=i+1,preco_antigo=i%3===1?preco+40:null;
   const options=colors.flatMap(([cor,photo],c)=>tamanhos.map((tamanho,s)=>{
     const url=typeof photo==='number'?photos(photo):origin+'/'+photo;
     return {id:id*100+c*10+s+1,produto_id:id,ativo:true,cor,tamanho,
       estoque:i===0&&c===2?0:c===0?(s?1:3):2,preco,preco_antigo,imagem_url:url,imagens:[url],ordem:c};
   }));
   variants.push(...options);
   products.push({id,ativo:true,nome,marca:brands[i],categoria,preco,preco_antigo,
     estoque:options.reduce((sum,v)=>sum+v.estoque,0),tamanhos,referencia:'DEMO-'+String(id).padStart(3,'0'),
     imagem_url:options[0].imagem_url,imagens:options[0].imagens,descricao:'Produto fictício da prévia. Imagem e estoque ilustrativos.',
     destaque_catalogo:[1,3,4,5,6,8].includes(id),criado_em:'2026-12-01T12:00:00Z'});
 });
 const themes=[{id:1,nome:'Seleção R Street',titulo:'Tênis e acessórios',texto:'Tons neutros para completar o look.',slug:'demonstracao',status:'ativo',local_exibicao:'ambos',cor_destaque:'#c8a96e',banner_url:origin+'/destaque-1.png',botao_texto:'Ver campanha',botao_link:'catalogo.html?campanha=demonstracao',produto_ids:[5,8,1000],criado_em:'2026-12-01T12:00:00Z'}];
 const ceps={'13720015':['Sao Jose do Rio Pardo','SP'],'13720000':['Sao Jose do Rio Pardo','SP'],'01001000':['Sao Paulo','SP'],'30140071':['Belo Horizonte','MG'],'40020000':['Salvador','BA']};
 if(window.Street){
  const extra=Street.fixtures();
  products.push(...extra.products);
  variants.push(...extra.variants);
 }
 const json=(data,status=200,headers={})=>Promise.resolve(new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json',...headers}}));
 const audit={requests:[],blockedWrites:0,externalBlocked:0};
 window.RStreetPreview={fixtureOnly:true,audit,
  catalog:()=>[...products.filter(p=>p.id<1000),...(window.Street?.fixtures().products||[])]};
 const message=text=>{
  document.querySelector('.preview-message')?.remove();
  const box=document.createElement('div');box.className='preview-message';box.setAttribute('role','status');box.textContent=text;document.body.append(box);setTimeout(()=>box.remove(),7000);
 };
 const filter=(rows,u)=>{
  let list=rows.filter(row=>[...u.searchParams].every(([key,value])=>{
   if(!['id','produto_id','ativo'].includes(key))return true;
   if(value.startsWith('eq.'))return String(row[key])===value.slice(3);
   if(value.startsWith('in.('))return value.slice(4,-1).split(',').includes(String(row[key]));
   return true;
  }));
  const total=list.length,offset=Number(u.searchParams.get('offset'))||0,limit=Number(u.searchParams.get('limit'))||total;
  list=list.slice(offset,offset+limit);
  return json(list,200,{'Content-Range':list.length?`${offset}-${offset+list.length-1}/${total}`:`*/${total}`});
 };
 window.fetch=async(input,options={})=>{
  if(options.signal?.aborted)throw new DOMException('Aborted','AbortError');
  const u=new URL(input instanceof Request?input.url:String(input),origin);
  const method=String(options.method||(input instanceof Request?input.method:'GET')).toUpperCase();
  audit.requests.push({path:u.pathname,method});
  if(!['GET','HEAD'].includes(method)){
   audit.blockedWrites++;
   return json({erro:'Ambiente de teste: pagamentos, emails e gravacoes reais estao bloqueados.',code:'PREVIEW_ONLY'},403);
  }
  if(![origin,'https://preview.invalid'].includes(u.origin)){audit.externalBlocked++;throw new TypeError('Conexao externa bloqueada na previa.');}
  const p=u.pathname;
  if(p==='/health')return json({status:'ok',app:'R Street Backend'});
  if(window.Street && ['/rest/v1/produtos','/rest/v1/produto_variantes'].includes(p)){
   const fresh=Street.fixtures();
   return filter(p.endsWith('/produtos')?[...products.filter(row=>row.id<1000),...fresh.products]:
     [...variants.filter(row=>row.produto_id<1000),...fresh.variants],u);
  }
  if(p==='/rest/v1/produtos')return filter(products,u);
  if(p==='/rest/v1/produto_variantes')return filter(variants,u);
  if(p==='/rest/v1/temas_site')return json(themes);
  if(p==='/rest/v1/home_destaques')return json([1,4,5].map(id=>{
    const product=products.find(p=>p.id===id);
    return {id,ativo:true,titulo:product.nome,marca:product.marca,link_url:'produto.html?id='+id,
      midias:[...new Set(variants.filter(v=>v.produto_id===id&&v.estoque>0).map(v=>v.imagem_url))].map(url=>({url,tipo:'image'}))};
  }));
  if(p.startsWith('/rest/'))return json([]);
  if(p==='/api/public-config')return json({gaMeasurementId:'',metaPixelId:''});
  if(p==='/api/engajamento/vitrines')return json({mais_vendidos:[7,4,8,2]});
  if(/^\/api\/engajamento\/avaliacoes\/produto\/\d+$/.test(p))return json({avaliacoes:[{id:1,nota:5,nome_cliente:'Cliente fictício',comentario:'Avaliação fictícia da prévia.',criado_em:'2026-12-01T12:00:00Z'}],total:1,media:5});
  if(p.startsWith('/api/'))return json({erro:'Disponivel apenas em simulacao nesta previa.'},403);
  const cep=p.match(/^\/ws\/(\d{8})\/json\/$/);
  if(cep){const city=ceps[cep[1]];return json(city?{cep:cep[1],localidade:city[0],uf:city[1],logradouro:'Rua de demonstracao',bairro:'Centro'}:{erro:true});}
  if(u.origin===origin)return nativeFetch(input,options);
  throw new TypeError('Recurso nao permitido.');
 };
 navigator.sendBeacon=()=>false;
 window.WebSocket=class{constructor(){throw new Error('Conexao desativada na previa.');}};
 window.EventSource=class{constructor(){throw new Error('Conexao desativada na previa.');}};
 const originalOpen=window.open.bind(window);
 window.open=(url,...args)=>{const u=new URL(url,origin);if(u.origin!==origin){message('Link externo desativado nesta previa.');return null;}return originalOpen(u.href,...args);};
 document.addEventListener('click',event=>{
  const link=event.target.closest('a[href]');if(!link)return;
  const u=new URL(link.href,origin);
  if(u.origin!==origin){event.preventDefault();event.stopImmediatePropagation();message('Contato, compartilhamento e links externos estao desativados no teste.');}
 },true);
 document.addEventListener('DOMContentLoaded',()=>{
  if(document.getElementById('adminMain'))return;
  const notice=document.createElement('aside');notice.className='preview-notice';notice.textContent='Prévia privada · Dados fictícios · Sem compras reais';
  const catalog=document.querySelector('.catalog-topbar');
  const home=document.querySelector('.hero');
  if(catalog)catalog.after(notice);
  else if(home)home.before(notice);
  else if(document.querySelector('body > nav')) document.querySelector('body > nav').after(notice);
  else document.body.prepend(notice);
  if(/checkout\.html$/.test(location.pathname)){
   const button=document.getElementById('btnFinalizar');
   if(button){button.textContent='Testar finalização (sem cobrança)';button.onclick=event=>{
     event.preventDefault();
     const recorded=window.Street?.simulate();
     message((recorded?'Conversão simulada no painel do Studio. ':'')+'Teste concluido: o pagamento real esta bloqueado. Nenhum pedido, cobranca ou email foi criado.');
   };}
   document.querySelectorAll('input').forEach(input=>input.setAttribute('autocomplete','off'));
  }
 });
})();
