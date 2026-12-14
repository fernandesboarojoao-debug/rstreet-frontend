(() => {
 'use strict';
 const nativeFetch=window.fetch.bind(window),origin=location.origin;
 const brands=['Acostamento','Aeropostale','TXC','Ogochi','Freeway','Nike','VLCS','Ogochi'];
 const names=['Camiseta basica de demonstracao','Camiseta casual de demonstracao','Camisa de demonstracao','Calca de demonstracao','Tenis de demonstracao','Camiseta esportiva de demonstracao','Camiseta urbana de demonstracao','Carteira de demonstracao'];
 const categories=['Camiseta','Camiseta','Camisa','Calca','Tenis','Camiseta','Camiseta','Acessorio'];
 const prices=[79.9,119.9,159.9,199.9,269.9,319.9,159.9,99.9];
 const image=i=>origin+(i%2?'/preview-shirt-alt.jpg':'/preview-shirt.jpg');
 const products=brands.map((marca,i)=>({id:i+1,ativo:true,nome:names[i],marca,categoria:categories[i],preco:prices[i],preco_antigo:i%3===1?prices[i]+40:null,estoque:8,tamanhos:['M','G'],referencia:'DEMO-'+String(i+1).padStart(3,'0'),imagem_url:image(i),imagens:[image(i),image(i+1)],descricao:'Produto ficticio para testar o layout. Imagens ilustrativas; nao representa o estoque ou uma oferta real da loja.',especificacoes_tecnicas:'Dados de demonstracao para conferir a apresentacao das informacoes.',dicas_conservacao:'Informacao ilustrativa do ambiente de teste.',destaque_catalogo:i<4,criado_em:'2026-12-01T12:00:00Z'}));
 const variants=products.flatMap((p,i)=>['Preto','Vinho','Marinho'].flatMap((cor,c)=>['M','G'].map((tamanho,s)=>({id:p.id*100+c*10+s+1,produto_id:p.id,ativo:true,cor,tamanho,estoque:c===2?0:c===0?(s?1:3):2,preco:p.preco,imagem_url:image(i+c),imagens:[image(i+c),image(i+c+1)],ordem:c,cor_hex:['#111111','#702233','#182c53'][c]}))));
 const themes=[{id:1,nome:'Colecao demonstracao',titulo:'Vitrine de teste',texto:'Campanha ficticia para conferir imagens, navegacao e produtos.',slug:'demonstracao',status:'ativo',local_exibicao:'ambos',cor_destaque:'#c8a96e',banner_url:origin+'/hero-primavera.png',banner_desktop_url:origin+'/hero-primavera.png',banner_mobile_url:origin+'/hero-primavera.png',botao_texto:'Ver campanha',botao_link:'catalogo.html?campanha=demonstracao',produto_ids:[1,2,3],criado_em:'2026-12-01T12:00:00Z'}];
 const ceps={'13720015':['Sao Jose do Rio Pardo','SP'],'13720000':['Sao Jose do Rio Pardo','SP'],'01001000':['Sao Paulo','SP'],'30140071':['Belo Horizonte','MG'],'40020000':['Salvador','BA']};
 if(window.Street){
  const extra=Street.fixtures();
  products.push(...extra.products);
  variants.push(...extra.variants);
 }
 const json=(data,status=200,headers={})=>Promise.resolve(new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json',...headers}}));
 const audit={requests:[],blockedWrites:0,externalBlocked:0};
 window.RStreetPreview={fixtureOnly:true,audit};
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
  if(p==='/rest/v1/home_destaques')return json([{id:1,ativo:true,titulo:'Novidades de demonstracao',descricao:'Vitrine ficticia',imagem_url:image(0),imagens:[image(0)],link:'catalogo.html?novos=1'}]);
  if(p.startsWith('/rest/'))return json([]);
  if(p==='/api/public-config')return json({gaMeasurementId:'',metaPixelId:''});
  if(p==='/api/engajamento/vitrines')return json({mais_vendidos:[1,2,4]});
  if(/^\/api\/engajamento\/avaliacoes\/produto\/\d+$/.test(p))return json({avaliacoes:[{id:1,nota:5,nome_cliente:'Cliente ficticio',comentario:'Avaliacao ficticia, apenas para testar a apresentacao desta secao.',criado_em:'2026-12-01T12:00:00Z'}],total:1,media:5});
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
  const notice=document.createElement('aside');notice.className='preview-notice';notice.textContent='AMBIENTE PRIVADO DE TESTE - dados ficticios; nenhuma compra sera realizada.';document.body.append(notice);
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
