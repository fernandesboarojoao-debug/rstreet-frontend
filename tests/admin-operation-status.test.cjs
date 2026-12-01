const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
function setup(configResponse){
 const target={textContent:'',innerHTML:''};
 const data={checkoutMaintenance:true,email:{configurado:true},estoque:{reservas_ativas:true},seguranca:{login_store:'shared_required',session_minutes:120,dedicated_token_secret:true,two_factor:false}};
 const scope=vm.createContext({AbortSignal,getAdminToken:()=>'',API:'https://api.example.invalid',authHeaders:()=>({}),checkAdminSessionResponse:()=>{},escapeAdminHtml:String,document:{getElementById:()=>target},fetch:async url=>url==='/api/public-config'?configResponse:{ok:true,json:async()=>data}});
 const html=fs.readFileSync(path.join(__dirname,'../admin.html'),'utf8');
 vm.runInContext('let operationRequest=0;'+html.slice(html.indexOf('async function loadOperacao()'),html.indexOf('async function enviarAvisoPedido(')),scope);
 return {scope,target,data};
}
test('operation diagnostics distinguish unavailable tracking config from missing IDs',async()=>{
 for(const response of [null,{ok:false},{ok:true,json:async()=>{throw new Error('bad json');}},{ok:true,json:async()=>[]}]){
  const {scope,target}=setup(response);await scope.loadOperacao();
  assert.match(target.innerHTML,/Não foi possível conferir a configuração/);
  assert.doesNotMatch(target.innerHTML,/ID não configurado/);
  assert.match(target.innerHTML,/Credenciais configuradas/);
  assert.match(target.innerHTML,/Bloqueio compartilhado exigido/);
 }
});
test('operation diagnostics do not equate configured IDs with verified delivery',async()=>{
 const {scope,target}=setup({ok:true,json:async()=>({gaMeasurementId:'G-TEST123',metaPixelId:'12345678'})});
 await scope.loadOperacao();assert.match(target.innerHTML,/recebimento dos eventos precisa ser confirmado/);
 assert.match(target.innerHTML,/120 minutos/);
 assert.match(target.innerHTML,/Ainda não disponível no admin/);
});
test('operation panel remains compatible with a server without the new security diagnostics',async()=>{
 const {scope,target,data}=setup({ok:true,json:async()=>({})});delete data.seguranca;
 await scope.loadOperacao();
 assert.match(target.innerHTML,/Diagnóstico indisponível nesta versão do servidor/);
 assert.match(target.innerHTML,/ID não configurado/);
 assert.doesNotMatch(target.innerHTML,/Bloqueio compartilhado exigido/);
});
