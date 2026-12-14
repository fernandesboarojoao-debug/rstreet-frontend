(() => {
  const {sheet,dialog,say,current,cutout,icon,tool,swap}=StudioUI;
  const $=sel=>dialog.querySelector(sel);
  const reading=()=>Street.read('trial:'+new Date().toLocaleDateString('pt-BR'),0);
  let source, layers, marks, detector, generation=0, part=0, idle, manual=false, result;
  let pose=null,before=18,original;
  const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
  function erase(){
    generation++;clearTimeout(idle);
    for(const canvas of [source,result,$('#fit')])if(canvas)canvas.width=canvas.height=0;
    source=layers=marks=result=pose=original=null;before=18;
    detector?.close();detector=null;part=0;manual=false;
    dialog.querySelectorAll('input[type=file]').forEach(el=>el.value='');
  }
  function renew(){
    clearTimeout(idle);
    idle=setTimeout(()=>{erase();dialog.close();say('Foto excluída após 10 minutos de inatividade.');},600000);
  }
  dialog.addEventListener('close',erase);
  window.addEventListener('pagehide',()=>{erase();dialog.close();});
  for(const evt of ['input','pointerdown','keydown'])dialog.addEventListener(evt,()=>{if(source)renew();});
  // Provider contract: local canvas in, pose anchors or manual placement out.
  // No URLs, credentials, telemetry or remote photo processing.
  const localPose={
    async locate(photo,signal){
      const {FilesetResolver,PoseLandmarker}=await import('./pose/vision_bundle.mjs');
      const runtime=await FilesetResolver.forVisionTasks('./pose/wasm');
      if(signal!==generation)return;
      const model=await PoseLandmarker.createFromOptions(runtime,{
        baseOptions:{modelAssetPath:'./pose/pose.task',delegate:'CPU'},runningMode:'IMAGE',numPoses:1
      });
      if(signal!==generation){model.close();return;}
      detector=model;
      try{
        const pts=model.detect(photo).landmarks[0];
        if(!pts||[11,12,23,24,27,28].some(i=>pts[i].visibility<.45))return;
        return pts.map(pt=>({x:pt.x*photo.width,y:pt.y*photo.height,visible:pt.visibility}));
      }finally{model.close();detector=null;}
    }
  };
  const provider=localPose;
  function anchor(photo,pts){
    const W=photo.width,H=photo.height;
    const at=(x,y)=>({x:x*W,y:y*H});
    const [a,b,c,d,e,f]=pts?[12,11,24,23,28,27].map(i=>pts[i]):[at(.36,.235),at(.64,.235),at(.42,.5),at(.58,.5),at(.41,.903),at(.59,.903)];
    const top=(a.y+b.y)/2,hip=(c.y+d.y)/2,torso=hip-top;
    const shoulders=clamp(Math.abs(a.x-b.x),torso*.72,torso*1.05);
    const leg=(e.y+f.y)/2-hip;
    if(pts&&(leg<.13*H||torso<.09*H||shoulders<.08*W)){
      manual=true;return anchor(photo,null);
    }
    const piece=(x,y,w,h,angle=0)=>({x,y,w,h,angle,dx:0,dy:0,scale:1,width:1,turn:0,visible:true});
    return [
      {...piece((a.x+b.x+c.x+d.x)/4,top+torso*.51,shoulders*1.65,torso*1.27,Math.atan2(b.y-a.y,Math.abs(b.x-a.x))),
       arms:pts?[[a,pts[14]],[b,pts[13]]].sort((a,b)=>a[0].x-b[0].x):null},
      {...piece((c.x+d.x+e.x+f.x)/4,hip+leg*.43,shoulders*1.09,leg*1.16),
       legs:pts?[[c,pts[26],e],[d,pts[25],f]].sort((a,b)=>a[0].x-b[0].x):null},
      {...piece((e.x+f.x)/2,(e.y+f.y)/2,shoulders*.7,Math.abs(torso)*.21),
       feet:pts?[[28,30,32],[27,29,31]].map(([ankle,heel,toe])=>{
         const a=pts[ankle],b=pts[heel],c=pts[toe];
         if(b.visible<.55||c.visible<.55)return a;
         return {x:(b.x+c.x)/2,y:(b.y+c.y)/2-torso*.075,flip:c.x>b.x,
           length:clamp(Math.hypot(b.x-c.x,b.y-c.y)*1.27,shoulders*.58,shoulders*.92)};
       }).sort((a,b)=>a.x-b.x):[e,f]}
    ];
  }
  function open(){
    if(!Street.config().tryOn||!Street.config().look)return say('Provador em pausa.');
    if(source&&marks)return stage();
    const limit=Street.config().limit,n=reading();
    sheet('Provador virtual',`<div class="pad"><p class="label">Simulação local · ${n}/${limit} hoje</p>
      <p>Use uma foto sua em pé, de frente, com boa luz e os pés visíveis. Nesta demonstração, a IA identifica a postura e posiciona as peças. A montagem não prevê caimento ou tamanho real.</p>
      <div class="row">${icon('ShieldCheck')}<small>A foto fica na memória deste aparelho. É descartada ao fechar o provador, sair da página, excluir ou após 10 minutos sem uso. Downloads e compartilhamentos ficam sob seu controle.</small></div>
      ${n>=limit?'<p>Limite diário deste navegador atingido. Volte amanhã.</p>':`
      <label class="consent"><input type="checkbox" id="ok">Tenho autorização para usar esta foto e aceito o processamento local.</label>
      <input type="file" id="album" accept="image/jpeg,image/png,image/webp" hidden>
      <input type="file" id="camera" accept="image/*" capture="user" hidden>
      <button data-fit="album" class="primary" disabled>${icon('ImagePlus')} Escolher foto</button>
      <button data-fit="camera" class="outline" disabled>${icon('Camera')} Tirar foto</button>
      <small>JPG, PNG ou WebP · até 10 MB. Em computadores, a câmera pode abrir a seleção de arquivos.</small>`}
      <p id="progress" role="status"></p></div>`);
    if(!$('#ok'))return;
    $('#ok').onchange=e=>dialog.querySelectorAll('button[data-fit]').forEach(b=>b.disabled=!e.target.checked);
    for(const input of dialog.querySelectorAll('[type=file]'))input.onchange=()=>load(input.files[0]);
  }
  async function load(file){
    if(!file||!$('#ok')?.checked)return;
    const id=++generation;
    $('#ok').disabled=true;dialog.querySelectorAll('button[data-fit]').forEach(b=>b.disabled=true);
    $('#progress').textContent='Preparando a imagem neste aparelho…';
    try{
      const photo=await Street.readPhoto(file);
      if(id!==generation||!dialog.open)return;
      const bmp=await createImageBitmap(photo);
      if(id!==generation||!dialog.open){bmp.close();return;}
      const ratio=Math.min(1,1400/Math.max(bmp.width,bmp.height));
      source=document.createElement('canvas');source.width=Math.round(bmp.width*ratio);source.height=Math.round(bmp.height*ratio);
      source.getContext('2d').drawImage(bmp,0,0,source.width,source.height);bmp.close();renew();
      $('#progress').innerHTML='Identificando postura no aparelho…<button class="outline" data-fit="skip">Ajustar manualmente</button>';
      let pts;
      try{pts=await provider.locate(source,id);}catch{}
      if(generation!==id||!dialog.open)return;
      prepare(pts);
    }catch{if(id===generation){erase();open();say('Não foi possível ler a foto. Use JPG, PNG ou WebP de até 10 MB.');}}
  }
  function prepare(pts){
    manual=!pts;marks=anchor(source,pts);pose=manual?null:pts;original=structuredClone(marks);
    const n=reading();
    if(n>=Street.config().limit){erase();open();return;}
    Street.write('trial:'+new Date().toLocaleDateString('pt-BR'),n+1);
    Street.track('fit',current().slice(0,3),{manual});
    stage();
  }
  async function stage(){
    const id=++generation;
    sheet('Provador virtual',`<div class="pad fit-pad">
      <section class="photo-view"><div class="fit-stage"><canvas id="fit" aria-label="Comparação da foto com as peças sobrepostas"></canvas><span>Antes</span><span>Depois</span></div>
      <div class="comparison"><button data-fit="before">Antes</button><input aria-label="Comparar antes e depois" type="range" id="compare" value="${before}" min="0" max="100"><button data-fit="after">Depois</button></div>
      <div class="row"><small>${manual?'Ajuste manual · postura não detectada ou ignorada':'Postura identificada por IA local'}<br>Simulação visual · sem garantia de caimento</small>${tool('erase-photo','Excluir foto','Trash2')}</div></section>
      <section class="adjust">
      <div class="strip">${current().slice(0,3).map((p,i)=>`<button class="fabric" data-fit="focus" data-index="${i}" aria-pressed="${part===i}"><img alt="" src="${p.img}"><span>${Street.labels[i]}</span></button>`).join('')}</div>
      <div class="row"><select aria-label="Peça para ajustar" id="part">${current().slice(0,3).map((p,i)=>`<option value="${i}" ${part===i?'selected':''}>${p.name}</option>`).join('')}</select>
      <button data-fit="swap" class="small">${icon('RefreshCw')} Trocar</button>${tool('toggle-layer','Exibir ou ocultar peça','Eye')}</div>
      <div class="split"><label>Escala<input type="range" min="50" max="180" id="scale"></label>
        <label>Largura<input type="range" min="55" max="165" id="width"></label></div>
      <details class="fine"><summary>Ajuste fino</summary>
        <div class="split"><label>Horizontal<input id="dx" type="range" min="-50" max="50"></label><label>Vertical<input id="dy" type="range" min="-70" max="70"></label></div>
        <label>Rotação<input type="range" id="turn" min="-45" max="45"></label></details>
      <button class="revert" data-fit="reset-piece">${icon('RotateCcw')} Restaurar ajuste da peça</button>
      <div class="split"><button class="small" data-fit="save">${icon('Download')} Salvar</button>
      <button class="small" data-fit="share">${icon('Share2')} WhatsApp</button></div>
      <small>Salva ou compartilha somente o resultado, sem a faixa de comparação. Acessórios não entram na imagem.</small>
      <button class="primary" data-act="buy">${icon('ShoppingBag')} Levar look · ${Street.cash(Street.total(current()))}</button>
      <button class="small" data-fit="erase">Excluir foto</button></section></div>`,'fitting');
    dialog.querySelectorAll('[data-fit]:not([data-fit="erase"]),.adjust input,.adjust select').forEach(el=>el.disabled=true);
    try{
      const assets=await Promise.all(current().slice(0,3).map(cutout));
      if(generation!==id||!source||!$('#fit'))return;
      layers=assets;
      dialog.querySelectorAll('[data-fit],.adjust input,.adjust select').forEach(el=>el.disabled=false);
      const canvas=$('#fit');result=document.createElement('canvas');
      canvas.width=result.width=source.width;canvas.height=result.height=source.height;
      const sync=()=>{
        const m=marks[part];
        $('#scale').value=m.scale*100;$('#dx').value=m.dx*100;$('#dy').value=m.dy*100;
        $('#width').value=m.width*100;$('#turn').value=m.turn;
        dialog.querySelectorAll('.fabric').forEach((button,i)=>{
          button.setAttribute('aria-pressed',String(part===i));
          button.classList.toggle('muted',!marks[i].visible);
        });
        $('[data-act="toggle-layer"]').setAttribute('aria-pressed',String(m.visible));
        draw();
      };
      $('#part').onchange=e=>{part=Number(e.target.value);sync();};
      for(const k of ['dx','dy','scale','width','turn'])$('#'+k).oninput=e=>{marks[part][k]=+e.target.value/(k==='turn'?1:100);draw();};
      $('#compare').oninput=e=>{before=+e.target.value;paintComparison();};
      $('[data-fit="reset-piece"]').onclick=()=>{marks[part]=structuredClone(original[part]);sync();};
      $('[data-act="toggle-layer"]').onclick=()=>{marks[part].visible=!marks[part].visible;sync();};
      for(const btn of dialog.querySelectorAll('.fabric'))btn.onclick=()=>{part=+btn.dataset.index;$('#part').value=part;sync();};
      for(const btn of dialog.querySelectorAll('.comparison button'))btn.onclick=()=>{
        before=btn.dataset.fit==='before'?100:0;$('#compare').value=before;paintComparison();
      };
      let drag;
      canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);drag={x:e.clientX,y:e.clientY,...{dx:marks[part].dx,dy:marks[part].dy}};};
      canvas.onlostpointercapture=()=>drag=null;
      canvas.onpointermove=e=>{
        if(!drag)return;
        marks[part].dx=clamp(drag.dx+(e.clientX-drag.x)/canvas.clientWidth,-.5,.5);
        marks[part].dy=clamp(drag.dy+(e.clientY-drag.y)/canvas.clientHeight,-.7,.7);sync();
      };
      sync();
    }catch{say('Imagem da peça indisponível. Feche e abra novamente.');}
  }
  // Sample two segments per leg instead of stretching the waist to the ankle span.
  function drawLegs(ctx,m,texture){
    const half=texture.width/2, height=texture.height;
    m.legs.forEach(([hip,knee,foot],i)=>{
      for(const [start,end,sy,sh,pad] of [[hip,knee,0,.55,.2],[knee,foot,.54,.46,.02]]){
        const len=Math.hypot(end.x-start.x,end.y-start.y);
        ctx.save();
        ctx.translate(start.x-m.x,start.y-m.y);
        ctx.rotate(-Math.atan2(end.x-start.x,end.y-start.y));
        const width=m.w*(sy===0 ? .68 : .64);
        ctx.drawImage(texture,i*half,sy*height,half,sh*height,-width*(i ? .59 : .41),-pad*len,width,(1.06+pad)*len);
        ctx.restore();
      }
    });
  }
  // Pivot only the sleeves of the flat-lay shirts; leave the chest print intact.
  function drawShirt(ctx,m,texture){
    const w=m.w,h=m.h;
    const paint=()=>ctx.drawImage(texture,-w/2,-h/2,w,h);
    const arms=m.arms.map(([shoulder,elbow],i)=>{
      const side=i?1:-1;
      const dx=elbow.x-shoulder.x,dy=elbow.y-shoulder.y;
      const raised=elbow.visible>.6&&side*dx>Math.max(.24*w,dy*.95);
      if(raised){
        const length=clamp(Math.hypot(dx,dy)*.64,w*.25,w*.39);
        const sleeve=h*.21;
        ctx.save();ctx.translate(side*w*.26,-h*.407);
        ctx.rotate(Math.atan2(dy,dx)-m.angle);
        ctx.beginPath();
        ctx.roundRect(-w*.07,-sleeve*.5,length+w*.10,sleeve,[sleeve*.35,2,2,sleeve*.30]);
        ctx.clip();
        // Use inner fabric so the angled edge of the flat photograph doesn't leave gaps.
        ctx.drawImage(texture,texture.width*.35,texture.height*.5,texture.width*.3,texture.height*.32,
          -w*.07,-sleeve*.5,length+w*.10,sleeve);
        ctx.fillStyle='rgba(0,0,0,.12)';ctx.fillRect(length+w*.01,-sleeve*.5,2,sleeve);
        ctx.restore();
      }
      return raised;
    });
    const left=arms[0]?-.303:-.5,right=arms[1] ? .303 : .5;
    ctx.save();ctx.beginPath();ctx.rect(left*w,-h*.5,(right-left)*w,h);
    ctx.clip();paint();ctx.restore();
  }
  // Restore visible face and hands after layering. Landmarks are never persisted.
  function foreground(ctx){
    if(!pose)return;
    const nose=pose[0],span=original[0].w/1.65;
    ctx.save();ctx.beginPath();
    if(nose.visible>.6){
      const r=clamp(Math.abs(pose[8].x-pose[7].x)*.66,span*.19,span*.37);
      ctx.ellipse(nose.x,nose.y,r,r*1.35,0,0,Math.PI*2);
    }
    for(const [wrist,finger] of [[15,19],[16,20]]){
      const a=pose[wrist],b=pose[finger];
      if(a.visible<.76||b.visible<.76)continue;
      const x=(a.x+b.x)/2,y=(a.y+b.y)/2;
      ctx.moveTo(x,y);
      ctx.ellipse(x,y,Math.max(span*.09,Math.hypot(a.x-b.x,a.y-b.y)*.69),span*.083,Math.atan2(b.y-a.y,b.x-a.x),0,Math.PI*2);
    }
    ctx.clip();ctx.drawImage(source,0,0);ctx.restore();
  }
  function draw(){
    if(!source||!result||!$('#fit'))return;
    const w=source.width,h=source.height,ctx=result.getContext('2d');
    ctx.drawImage(source,0,0);
    for(const i of [1,2,0]){
      const m=marks[i];if(!m.visible)continue;
      for(const [j,pt] of (m.feet||[m]).entries()){
        ctx.save();ctx.translate(pt.x+w*m.dx,pt.y+h*m.dy);
        const flip=pt.flip??(j===1);
        ctx.rotate(m.angle+m.turn*Math.PI/180);ctx.scale((flip?-1:1)*m.scale*m.width,m.scale);
        if(m.legs)drawLegs(ctx,m,layers[i]);
        else if(m.arms)drawShirt(ctx,m,layers[i]);
        else {
          const width=pt.length||m.w;
          ctx.drawImage(layers[i],-width/2,-m.h*(pt.length ? .5 : m.feet ? .28 : .5),width,m.h);
        }
        ctx.restore();
      }
    }
    foreground(ctx);
    paintComparison();
  }
  function paintComparison(){
    if(!result||!$('#fit'))return;
    const w=source.width,h=source.height;
    const display=$('#fit').getContext('2d'), x=Math.round(w*before/100);
    $('.fit-stage span:first-of-type').hidden=before<14;
    $('.fit-stage span:last-child').hidden=before>86;
    display.drawImage(result,0,0);
    if(x)display.drawImage(source,0,0,x,h,0,0,x,h);
    display.fillStyle='#fff';if(x&&x<w)display.fillRect(x,0,3,h);
  }
  async function exportPhoto(share){
    if(!result)return;
    const id=generation;
    const blob=await new Promise(done=>result.toBlob(done,'image/jpeg',.93));
    if(id!==generation||!blob)return;
    const file=new File([blob],'r-street-simulacao.jpg',{type:blob.type});
    if(share&&navigator.canShare?.({files:[file]})){
      try{await navigator.share({files:[file],title:'R Street Studio · Simulação'});return;}
      catch(e){if(e.name==='AbortError')return;}
    }
    const a=document.createElement('a');a.href=URL.createObjectURL(file);a.download=file.name;a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),1000);
    if(share)say('Anexe a imagem salva no WhatsApp. Este navegador não compartilha arquivos diretamente.');
  }
  dialog.addEventListener('click',e=>{
    const a=e.target.closest('button');if(!a)return;
    const action=a.dataset.fit;
    if(action==='album'||action==='camera')$('#'+action)?.click();
    if(action==='skip'&&source){generation++;prepare();}
    if(action==='swap'){result=null;swap(part,true);}
    if(action==='erase'||a.dataset.act==='erase-photo'){erase();open();say('Foto excluída do provador.');}
    if(action==='save'||action==='share')exportPhoto(action==='share');
  });
  window.Fitting={open};
})();
