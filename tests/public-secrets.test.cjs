const test=require('node:test'),assert=require('node:assert/strict');
const {secretKinds}=require('../scripts/check-public-secrets.cjs');
function token(role){return ['eyJhbGciOiJIUzI1NiJ9',Buffer.from(JSON.stringify({role})).toString('base64url'),'fake_signature'].join('.');}
test('public source checks reject private credentials without disclosing their values',()=>{
 for(const value of ['sb_'+'secret_'+'x'.repeat(25),'re_'+'x'.repeat(32),'APP_'+'USR-12345678-'+'x'.repeat(20),'-----BEGIN '+'PRIVATE KEY-----',token('service_role')]){
  const kinds=secretKinds(value);assert.equal(kinds.length,1);assert.ok(!kinds.includes(value));
 }
});
test('public source checks permit anonymous catalog keys and server environment references',()=>{
 assert.deepEqual(secretKinds(token('anon')),[]);
 assert.deepEqual(secretKinds("process.env.SUPABASE_KEY; process.env.RESEND_API_KEY; 'G-123ABC'"),[]);
});
