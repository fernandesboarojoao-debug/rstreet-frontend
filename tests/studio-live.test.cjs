const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = file => fs.readFileSync(path.resolve(__dirname,'..',file),'utf8');

async function fixture(){
  const rows = new Map();
  const response = {look:true,tryOn:true,limit:5,items:['M','40','41'].map((size,i)=>({
    id:101+i,productId:i+1,name:'Item '+i,category:'casual',color:'Preto',slot:i,
    variants:[{variant:101+i,size,stock:1,price:10990,img:'item.jpg'}]
  }))};
  const ctx = {structuredClone,AbortSignal,navigator:{},window:{},
    localStorage:{getItem:k=>rows.get(k),setItem:(k,v)=>rows.set(k,v)},
    fetch:async url=>{
      assert.equal(url,'https://rstreet-backend.onrender.com/api/studio');
      return {ok:true,json:async()=>structuredClone(response)};
    }};
  vm.runInNewContext(read('studio-core.js'),ctx);
  const app=ctx.window.Street;
  await app.init();
  return {app,response,look:app.suggest(app.pref)[0]};
}

test('Studio validates every variation again before a single cart write, even without Web Locks',async()=>{
  const {app,response,look}=await fixture();
  const last=response.items.at(-1).variants[0];
  last.price++;
  await assert.rejects(app.buy(look),/seleção mudou/);
  last.price--;last.stock=0;
  await assert.rejects(app.buy(look),/estoque/);
  last.stock=1;response.look=false;
  await assert.rejects(app.buy(look),/pausada/);
  assert.equal(app.cart().length,0);
  response.look=true;
  await app.buy(look);
  assert.deepEqual(Array.from(app.cart(),l=>[l.id,l.produto_variante_id,l.qty,l.preco]),[[1,101,1,109.9],[2,102,1,109.9],[3,103,1,109.9]]);
  await assert.rejects(app.buy(look),/estoque/);
  assert.equal(app.cart().length,3);
});

test('Studio respects exact budget, size and paused settings',async()=>{
  const {app}=await fixture();
  assert.equal(app.suggest({...app.pref,budget:32969}).length,0);
  assert.equal(app.suggest({...app.pref,budget:32970}).length,1);
  assert.equal(app.suggest({...app.pref,sizes:['GG','40','41']}).length,0);
});

test('live Studio excludes the simulator, client-side admin settings and external photo generation',()=>{
  for(const file of ['studio.html','studio-core.js','studio.js','studio-fitting.js','studio-admin.js']){
    assert.doesNotMatch(read(file),/preview-sandbox|api\/try-on|FASHN|simulated|LAB-38|studio:settings/);
  }
  assert.match(read('admin.html'),/id="tab-studio"/);
  assert.match(read('studio-admin.js'),/authHeaders\(/);
});
