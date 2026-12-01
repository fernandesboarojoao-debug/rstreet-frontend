const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const read=name=>fs.readFileSync(path.join(__dirname,'..',name),'utf8');
test('oversized or malformed spreadsheets are rejected without clearing an existing preview',()=>{
 const vm=require('node:vm'),messages=[];
 class Reader { readAsBinaryString(){this.onload({target:{result:'bad'}});} }
 const scope=vm.createContext({FileReader:Reader,XLSX:{read(){throw new Error('bad file');}},toast:m=>messages.push(m)});
 const html=read('admin.html');
 vm.runInContext(html.slice(html.indexOf('function processFile('),html.indexOf('const FIELD_MAP')),scope);
 scope.processFile({name:'big.xlsx',size:6*1024*1024});
 assert.match(messages.pop(),/5 MB/);
 scope.processFile({name:'bad.xlsx',size:10});
 assert.match(messages.pop(),/possível ler/);
});
test('admin no longer offers legacy database setup SQL in the operational panel',()=>{
 const html=read('admin.html');
 assert.doesNotMatch(html,/SQL_CODE|sqlCode|copySQL|CREATE TABLE IF NOT EXISTS/);
 assert.match(html,/id="emailTestForm"/);
 assert.match(html,/id="homeHighlightsEditor"/);
});
test('admin CSP excludes advertising scripts and limits external scripts to pinned imports',()=>{
 const config=JSON.parse(read('vercel.json'));
 const policy=config.routes.find(r=>r.src==='^/admin\\.html$').headers['Content-Security-Policy'];
 assert.match(policy,/frame-src 'none'/);
 assert.match(policy,/base-uri 'none'/);
 assert.match(policy,/worker-src 'none'/);
 const scripts=policy.split(';').find(v=>v.trim().startsWith('script-src'));
 assert.doesNotMatch(scripts,/googletagmanager|facebook|unsafe-eval/);
 const html=read('admin.html');
 for(const [,url] of html.matchAll(/<script[^>]*src="(https:[^"]+)"/g)){
  assert.ok(scripts.split(/\s+/).includes(url),url);
  assert.ok(html.includes(`src="${url}" integrity="`));
 }
});

test('spreadsheet reader is patched, pinned and retains XLS/XLSX import compatibility',()=>{
 const crypto=require('node:crypto');
 const bytes=fs.readFileSync(path.join(__dirname,'../vendor-xlsx-0.20.3.min.js'));
 const integrity='sha384-'+crypto.createHash('sha384').update(bytes).digest('base64');
 const html=read('admin.html');
 assert.ok(html.includes(`src="vendor-xlsx-0.20.3.min.js" integrity="${integrity}"`));
 assert.doesNotMatch(html,/xlsx\/0\.18\.5/);
 const XLSX=require('../vendor-xlsx-0.20.3.min.js');
 assert.equal(XLSX.version,'0.20.3');
 const rows=[{nome:'Calça de teste',marca:'Violações',preco:159.90,estoque:3}];
 const book=XLSX.utils.book_new();XLSX.utils.book_append_sheet(book,XLSX.utils.json_to_sheet(rows),'Produtos');
 for(const bookType of ['xlsx','xls']){
  const binary=XLSX.write(book,{type:'binary',bookType});
  const parsed=XLSX.read(binary,{type:'binary'});
  assert.deepEqual(XLSX.utils.sheet_to_json(parsed.Sheets[parsed.SheetNames[0]],{defval:''}),rows);
 }
});
