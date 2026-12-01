const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
test('finishing initial page loading cannot close a menu opened by the visitor',()=>{
 const classes=new Set(),events={},body={style:{overflow:''}};
 const button={getClientRects:()=>[{}],focus(){}};
 const menu={inert:true,classList:{contains:k=>classes.has(k),toggle:(k,on)=>on?classes.add(k):classes.delete(k)},querySelectorAll:()=>[button],addEventListener(){}};
 const trigger={setAttribute(){},getClientRects:()=>[{}],focus(){}};
 const window={addEventListener:(name,handler)=>{events[name]=handler;}};
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../rstreet-menu.js'),'utf8'),{window,document:{body,querySelector:q=>q==='[data-nav-drawer]'?menu:trigger},getComputedStyle:()=>({visibility:'visible'})});
 window.rstreetNavigation.toggle();assert.equal(menu.inert,false);assert.equal(body.style.overflow,'hidden');
 events.pageshow({persisted:false});assert.equal(menu.inert,false);assert.equal(classes.has('open'),true);
 events.pageshow({persisted:true});assert.equal(menu.inert,true);assert.equal(classes.has('open'),false);assert.equal(body.style.overflow,'');
});
