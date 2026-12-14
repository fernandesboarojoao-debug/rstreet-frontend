(() => {
  const {sheet,dialog,say,current,cutout,icon,tool,swap}=StudioUI;
  const $=sel=>dialog.querySelector(sel);
  const reading=()=>Street.read('trial:'+new Date().toLocaleDateString('pt-BR'),0);
  let source, layers, marks, detector, generation=0, part=0, idle, manual=false, result;
  const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
  function erase(){
    generation++;clearTimeout(idle);
    for(const canvas of [source,result,$('#fit')])if(canvas)canvas.width=canvas.height=0;
    source=layers=marks=result=null;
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
        return pts.map(pt=>({x:pt.x*photo.width,y:pt.y*photo.height}));
      }finally{model.close();detector=null;}
    }
  };
  const provider=localPose;
  function anchor(photo,pts){
    const W=photo.width,H=photo.height;
    const at=(x,y)=>({x:x*W,y:y*H});
    const [a,b,c,d,e,f]=pts?[12,11,24,23,28,27].map(i=>pts[i]):[at(.36,.235),at(.64,.235),at(.42,.5),at(.58,.5),at(.41,.903),at(.59,.903)];
    const top=(a.y+b.y)/2,hip=(c.y+d.y)/2,torso=hip-top;
    const shoulders=clamp(Math.abs(a.x-b.x),torso*.61,torso*1.05);
    const leg=(e.y+f.y)/2-hip;
    if(pts&&(leg<.13*H||torso<.09*H||shoulders<.08*W)){
      manual=true;return anchor(photo,null);
    }
    const piece=(x,y,w,h,angle=0)=>({x,y,w,h,angle,dx:0,dy:0,scale:1,visible:true});
    return [
      piece((a.x+b.x+c.x+d.x)/4,top+torso*.51,shoulders*1.65,torso*1.27,Math.atan2(b.y-a.y,Math.abs(b.x-a.x))),
      {...piece((c.x+d.x+e.x+f.x)/4,hip+leg*.43,shoulders*1.09,leg*1.16),
       legs:pts?[[c,pts[26],e],[d,pts[25],f]].sort((a,b)=>a[0].x-b[0].x):null},
      {...piece((e.x+f.x)/2,(e.y+f.y)/2,shoulders*.65,Math.abs(leg)*.15),feet:[e,f].sort((a,b)=>a.x-b.x)}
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
    if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>10485760)return say('Escolha JPG, PNG ou WebP de até 10 MB.');
    const id=++generation;
    $('#ok').disabled=true;dialog.querySelectorAll('button[data-fit]').forEach(b=>b.disabled=true);
    $('#progress').textContent='Preparando a imagem neste aparelho…';
    try{
      const bmp=await createImageBitmap(file);
      if(id!==generation||!dialog.open){bmp.close();return;}
      const ratio=Math.min(1,1400/Math.max(bmp.width,bmp.height));
      source=document.createElement('canvas');source.width=Math.round(bmp.width*ratio);source.height=Math.round(bmp.height*ratio);
      source.getContext('2d').drawImage(bmp,0,0,source.width,source.height);bmp.close();renew();
      $('#progress').innerHTML='Identificando postura no aparelho…<button class="outline" data-fit="skip">Ajustar manualmente</button>';
      let pts;
      try{pts=await provider.locate(source,id);}catch{}
      if(generation!==id||!dialog.open)return;
      prepare(pts);
    }catch{if(id===generation){erase();open();say('Não foi possível ler a foto. Use outro arquivo.');}}
  }
  function prepare(pts){
    manual=!pts;marks=anchor(source,pts);
    const n=reading();
    if(n>=Street.config().limit){erase();open();return;}
    Street.write('trial:'+new Date().toLocaleDateString('pt-BR'),n+1);
    Street.track('fit',current().slice(0,3),{manual});
    stage();
  }
  async function stage(){
    const id=++generation;
    sheet('Provador virtual',`<div class="pad fit-pad">
      <div class="row"><small>${manual?'Ajuste manual · postura não detectada ou ignorada':'Postura identificada por IA local'}<br>Simulação visual · sem garantia de caimento</small>${tool('erase-photo','Excluir foto','Trash2')}</div>
      <div class="fit-stage"><canvas id="fit" aria-label="Comparação da foto com as peças sobrepostas"></canvas><span>Antes</span><span>Depois</span></div>
      <label>Comparar antes e depois<input type="range" id="compare" value="18" min="0" max="100"></label>
      <div class="row"><select aria-label="Peça para ajustar" id="part">${current().slice(0,3).map((p,i)=>`<option value="${i}" ${part===i?'selected':''}>${p.name}</option>`).join('')}</select>
      <button data-fit="swap" class="small">${icon('RefreshCw')} Trocar</button>${tool('toggle-layer','Exibir ou ocultar peça','Eye')}</div>
      <label>Escala da peça<input type="range" min="50" max="180" id="scale"></label>
      <div class="split"><label>Horizontal<input id="dx" type="range" min="-50" max="50"></label><label>Vertical<input id="dy" type="range" min="-70" max="70"></label></div>
      <div class="split"><button class="small" data-fit="save">${icon('Download')} Salvar</button>
      <button class="small" data-fit="share">${icon('Share2')} WhatsApp</button></div>
      <small>Salva ou compartilha somente o resultado, sem a faixa de comparação. Acessórios não entram na imagem.</small>
      <button class="primary" data-act="buy">${icon('ShoppingBag')} Levar look · ${Street.cash(Street.total(current()))}</button>
      <button class="small" data-fit="erase">Excluir foto</button></div>`);
    try{
      const assets=await Promise.all(current().slice(0,3).map(cutout));
      if(generation!==id||!source||!$('#fit'))return;
      layers=assets;
      const canvas=$('#fit');result=document.createElement('canvas');
      canvas.width=result.width=source.width;canvas.height=result.height=source.height;
      const sync=()=>{
        const m=marks[part];
        $('#scale').value=m.scale*100;$('#dx').value=m.dx*100;$('#dy').value=m.dy*100;
        $('[data-act="toggle-layer"]').setAttribute('aria-pressed',String(m.visible));
        draw();
      };
      $('#part').onchange=e=>{part=Number(e.target.value);sync();};
      for(const k of ['dx','dy','scale'])$('#'+k).oninput=e=>{marks[part][k]=+e.target.value/100;draw();};
      $('#compare').oninput=draw;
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
        ctx.drawImage(texture,i*half,sy*height,half,sh*height,-m.w*.29,-pad*len,m.w*.58,(1.04+pad)*len);
        ctx.restore();
      }
    });
  }
  function draw(){
    if(!source||!result||!$('#fit'))return;
    const w=source.width,h=source.height,ctx=result.getContext('2d');
    ctx.drawImage(source,0,0);
    for(const i of [1,2,0]){
      const m=marks[i];if(!m.visible)continue;
      for(const [j,pt] of (m.feet||[m]).entries()){
        ctx.save();ctx.translate(pt.x+w*m.dx,pt.y+h*m.dy);
        ctx.rotate(m.angle);ctx.scale(j?-m.scale:m.scale,m.scale);
        if(m.legs)drawLegs(ctx,m,layers[i]);
        else ctx.drawImage(layers[i],-m.w/2,-m.h*(m.feet ? .28 : .5),m.w,m.h);
        ctx.restore();
      }
    }
    const display=$('#fit').getContext('2d'), x=Math.round(w*+$('#compare').value/100);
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
    if(a.dataset.act==='toggle-layer'){marks[part].visible=!marks[part].visible;a.setAttribute('aria-pressed',String(marks[part].visible));draw();}
    if(action==='erase'||a.dataset.act==='erase-photo'){erase();open();say('Foto excluída do provador.');}
    if(action==='save'||action==='share')exportPhoto(action==='share');
  });
  window.Fitting={open};
})();
