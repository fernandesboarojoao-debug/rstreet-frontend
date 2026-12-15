const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const read = name => fs.readFileSync(path.resolve(__dirname,'..',name),'utf8');

function preview() {
  const memory = new Map(), handlers = {};
  const ctx = vm.createContext({
    window:{}, location:{origin:'https://preview.invalid'}, structuredClone, navigator:{},
    localStorage:{getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v)},
    addEventListener:(name,fn)=>{handlers[name]=fn;},clearTimeout,setTimeout,
    dispatchEvent:e=>handlers[e.type]?.(e), Event
  });
  vm.runInContext(read('preview-layout/studio-core.js'),ctx);
  return ctx.window.Street;
}

test('the preview hosts Studio in the test panel and keeps the real admin and database blocked',()=>{
  const files=['admin.html','preview-layout/painel.html'];
  for(const file of files)assert.match(read(file),/<studio-admin>/);
  const rules=JSON.parse(read('preview-layout/vercel.json')).routes;
  for(const endpoint of ['/admin.html','/rest/v1/produtos','/api/pedidos']){
    assert.ok(rules.some(r=>r.status===403 && new RegExp(r.src).test(endpoint)));
  }
  assert.doesNotMatch(read('preview-layout/studio.html'),/gestao\.html|painel\.html/);
  assert.match(read('preview-layout/gestao.html'),/painel\.html#studio/);
  assert.doesNotMatch(read('preview-layout/painel.html'),/rstreet-backend|supabase|name="password"/);
});

test('campaign boundaries use the same price for Studio and the storefront',()=>{
  const app=preview(),p=app.catalog()[0];
  const cfg={...app.config(),campaign:'Teste',discount:10,promo:[p.id],start:'2035-02-01T00:00',end:'2035-03-01T00:00'};
  assert.equal(app.catalog(cfg,new Date(cfg.start))[0].price,10791);
  assert.equal(app.catalog(cfg,new Date(cfg.end))[0].price,p.original);
  app.write('settings',{...cfg,start:'2020-01-01T00:00',end:'2099-01-01T00:00'});
  assert.equal(app.fixtures().products[0].preco,107.91);
  assert.equal(app.fixtures().variants[0].preco,107.91);
});

test('hiding an item excludes it from Studio, not the store; stale looks never enter the cart',async()=>{
  const app=preview(),look=app.suggest(app.pref)[0],p=look[2],cfg=app.config();
  app.write('settings',{...cfg,hidden:[p.id]});
  assert.ok(app.fixtures().products.some(item=>item.id===p.id));
  assert.ok(!app.options(app.pref).some(item=>item.id===p.id));
  await assert.rejects(app.buy(look),/seleção mudou/);
  app.write('settings',{...cfg,stock:{[p.variant]:0}});
  await assert.rejects(app.buy(look),/limite de estoque/);
  assert.equal(app.cart().length,0);
});

test('a simulated conversion is recorded only once and does not reduce stock',async()=>{
  const app=preview(),look=app.suggest(app.pref)[0],before=app.catalog();
  await app.buy(look);
  assert.equal(app.simulate(),true);
  assert.equal(app.simulate(),false);
  assert.equal(app.read('events').filter(e=>e.type==='simulated').length,1);
  assert.deepEqual(app.catalog(),before);
});
