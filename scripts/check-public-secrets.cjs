const fs=require('node:fs'),path=require('node:path');

function secretKinds(source){
 const found=[];
 const patterns=[
  ['private-key',/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/],
  ['supabase-secret',/\bsb_secret_[A-Za-z0-9_-]{20,}\b/],
  ['payment-secret',/\bAPP_USR-\d{6,}-[A-Za-z0-9-]{15,}\b/],
  ['mail-secret',/\bre_[A-Za-z0-9]{24,}\b/],
 ];
 for(const [kind,pattern] of patterns)if(pattern.test(source))found.push(kind);
 for(const match of source.matchAll(/\beyJ[A-Za-z0-9_-]+\.([A-Za-z0-9_-]+)\.[A-Za-z0-9_-]+/g)){
  try{if(JSON.parse(Buffer.from(match[1],'base64url').toString('utf8')).role==='service_role')found.push('supabase-service-role');}catch{}
 }
 return [...new Set(found)];
}

function verifyPublicSources(root){
 const files=[];
 for(const entry of fs.readdirSync(root,{withFileTypes:true})){
  if(entry.isFile()&&/\.(html|js|json|css|txt)$/i.test(entry.name))files.push(entry.name);
 }
 const api=path.join(root,'api');
 function walk(dir){for(const entry of fs.readdirSync(dir,{withFileTypes:true})){
  const file=path.join(dir,entry.name);
  if(entry.isDirectory())walk(file);else if(/\.(js|json)$/i.test(entry.name))files.push(path.relative(root,file));
 }}
 if(fs.existsSync(api))walk(api);
 const failures=files.flatMap(file=>secretKinds(fs.readFileSync(path.join(root,file),'utf8')).map(kind=>`${file}: ${kind}`));
 if(failures.length)throw new Error('Possivel segredo em arquivo publico. Publicacao bloqueada.\n'+failures.join('\n'));
 return files.length;
}
module.exports={secretKinds,verifyPublicSources};
if(require.main===module){try{console.log(`Verificacao de segredos: ${verifyPublicSources(path.resolve(__dirname,'..'))} arquivos conferidos.`);}catch(e){console.error(e.message);process.exitCode=1;}}
