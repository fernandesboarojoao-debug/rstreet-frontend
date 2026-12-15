// Run with node --test studio-try-on.test.cjs. All outbound traffic is stubbed.
const test=require('node:test');
const assert=require('node:assert/strict');
const handler=require('./preview-layout/api/try-on.js');
const mockConfig={VERCEL_ENV:'preview',STUDIO_PAID_PROVIDER:'fashn-max-2k',
  STUDIO_MAX_RENDERS:'1',STUDIO_FASHN_KEY:'fake',STUDIO_QUOTA_TOKEN:'fake',
  STUDIO_QUOTA_URL:'https://fixture.upstash.io',VERCEL_URL:'example.test'};
const photo='data:image/jpeg;base64,'+Buffer.from([255,216,255,...Array(450).fill(1),255,217]).toString('base64');
const request={method:'POST',headers:{origin:'https://example.test',host:'example.test',
  'sec-fetch-site':'same-origin','content-type':'application/json'},
  body:{id:crypto.randomUUID(),photo,outfit:photo,consent:true}};
async function call(fields={}){
  const res={setHeader(){},status(code){this.code=code;return this;},json(body){return {code:this.code,body}}};
  return handler({...request,...fields},res);
}
test('disabled, consent, origin, quota and single full-look generation',async t=>{
  let calls=[],jobs=0,quota=0;
  t.mock.method(global,'fetch',async(url,options)=>{
    calls.push(url);
    if(url===mockConfig.STUDIO_QUOTA_URL){
      assert(!options.body.includes(photo));
      return Response.json({result:quota++===0?1:0});
    }
    if(url==='https://api.fashn.ai/v1/run'){
      jobs++;
      const data=JSON.parse(options.body);
      assert.equal(data.model_name,'tryon-max');
      assert.equal(data.inputs.return_base64,true);
      assert.equal(data.inputs.num_images,1);
      assert.equal(data.inputs.resolution,'2k');
      assert.equal(data.inputs.generation_mode,'quality');
      return Response.json({id:'fake-job'});
    }
    assert.equal(url,'https://api.fashn.ai/v1/status/fake-job');
    return Response.json({status:'completed',output:[photo]});
  });
  Object.assign(process.env,mockConfig,{VERCEL_ENV:'production'});
  assert.equal((await call()).code,403);
  assert.deepEqual((await call({method:'GET'})).body,{enabled:false});
  Object.assign(process.env,mockConfig,{STUDIO_MAX_RENDERS:'0'});
  assert.equal((await call()).code,403);
  Object.assign(process.env,mockConfig);
  assert.equal((await call({headers:{...request.headers,origin:'https://other.test'}})).code,403);
  for(const invalid of [{consent:false},{photo:'https://example.test'},{id:'no'},{outfit:'data:text/plain,invalid'}])
    assert.equal((await call({body:{...request.body,...invalid}})).code,400);
  assert.equal(calls.length,0);
  assert.deepEqual(await call(),{code:200,body:{image:photo}});
  assert.equal((await call()).code,429);
  assert.equal(jobs,1);
});
