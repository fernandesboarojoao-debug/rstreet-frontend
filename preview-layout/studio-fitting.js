(() => {
  const {sheet,dialog,say,current,cutout,icon,tool,swap}=StudioUI;
  const $=sel=>dialog.querySelector(sel);
  const reading=()=>Street.read('trial:'+new Date().toLocaleDateString('pt-BR'),0);
  let source,layers,marks,generation=0,part=0,idle,result,model,original,remote,request;
  let before=0;
  const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
  function erase(){
    generation++;clearTimeout(idle);request?.abort();request=null;remote?.close();remote=null;
    for(const canvas of [source,result,$('#fit')])if(canvas)canvas.width=canvas.height=0;
    source=layers=marks=result=model=original=null;before=0;part=0;
    dialog.querySelectorAll('input[type=file]').forEach(el=>el.value='');
  }
  function renew(){
    clearTimeout(idle);
    idle=setTimeout(()=>{erase();dialog.close();say('Foto excluída após 10 minutos de inatividade.');},600000);
  }
  dialog.addEventListener('close',erase);
  window.addEventListener('pagehide',()=>{erase();dialog.close();});
  for(const evt of ['input','pointerdown','keydown'])dialog.addEventListener(evt,()=>{if(source)renew();});
  function anchor({neck,hip,foot,span,waist,p}){
    const piece=(x,y)=>({x,y,dx:0,dy:0,scale:1,width:1,turn:0,visible:true});
    return [piece(neck.x,(neck.y+waist)/2),piece(hip.x,(waist+foot.y)/2),
      {...piece(foot.x,foot.y),visible:false,feet:[[30,32],[29,31]].map(([a,b])=>{
        const width=clamp(Math.hypot(p[a].x-p[b].x,p[a].y-p[b].y)*1.15,span*.32,span*.6);
        return {x:(p[a].x+p[b].x)/2,y:Math.max(p[a].y,p[b].y),width,flip:p[b].x>p[a].x};
      })}];
  }
  function open(reason=''){
    if(!Street.config().tryOn||!Street.config().look)return say('Provador em pausa.');
    if(source&&marks)return stage();
    const limit=Street.config().limit,n=reading();
    sheet('Provador virtual',`<div class="pad fitting-start">
      <p class="label">Encaixe local · ${n}/${limit} hoje</p>
      ${reason?'<p class="fit-reason" role="alert">'+reason+' Nenhuma tentativa descontada.</p>':''}
      <div class="fit-preview">${current().slice(0,3).map(p=>'<img src="'+p.img+'" alt="'+p.name+'">').join('')}</div>
      <h3>Uma boa foto faz diferença</h3>
      <p>De frente, da cabeça aos pés. Use camiseta e calça, com os braços relaxados e boa luz.</p>
      <p>A prévia aplica cores e texturas sobre sua roupa. Não altera o corte nem prevê o tamanho. O tênis é um ajuste manual opcional.</p>
      <div class="row">${icon('ShieldCheck')} <small>No modo local a foto fica na memória deste aparelho. É descartada ao fechar o provador, sair da página, excluir ou após 10 minutos sem uso. Downloads e compartilhamentos ficam sob seu controle.</small></div>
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
    $('.fit-reason')?.remove();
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
      const active=()=>generation===id&&dialog.open;
      const progress=msg=>{if(active())$('#progress').textContent=msg;};
      progress('Conferindo enquadramento e postura…');
      let analysis;
      try{analysis=await StudioContour.locate(source,active,progress);}
      catch{analysis={reason:'A análise local não carregou. Confira a conexão e tente novamente.'};}
      if(!active())return;
      if(analysis.reason){erase();open(analysis.reason);return;}
      model=analysis;
      marks=anchor(model);original=structuredClone(marks);
      await stage(true);
    }catch{if(id===generation){erase();open('Não foi possível ler a foto. Use JPG, PNG ou WebP de até 10 MB.');}}
  }
  function count(){
    const n=reading();
    if(n>=Street.config().limit){erase();open();return;}
    Street.write('trial:'+new Date().toLocaleDateString('pt-BR'),n+1);
    Street.track('fit',current().slice(0,3),{mode:'contour'});
  }
  async function stage(first=false){
    remote?.close();remote=null;request?.abort();request=null;
    const id=++generation;
    sheet('Provador virtual',`<div class="pad fit-pad">
      <section class="photo-view"><div class="fit-stage"><canvas id="fit" aria-label="Comparação da foto com as peças sobrepostas"></canvas><span>Antes</span><span>Depois</span></div>
      <div class="comparison"><button data-fit="before">Antes</button><input aria-label="Comparar antes e depois" type="range" id="compare" value="${before}" min="0" max="100"><button data-fit="after">Depois</button></div>
      <div class="row"><small><strong id="mode">Roupa identificada por IA local</strong><br>Simulação visual · sem garantia de caimento</small>${tool('erase-photo','Excluir foto','Trash2')}</div></section>
      <section class="adjust">
      <div id="render-mode" role="status">Encaixe de textura · sem geração externa</div>
      <div class="local-tools">
      <div class="strip">${current().slice(0,3).map((p,i)=>`<button class="fabric" data-fit="focus" data-index="${i}" aria-pressed="${part===i}"><img alt="" src="${p.img}"><span>${Street.labels[i]}</span></button>`).join('')}</div>
      <div class="row"><select aria-label="Peça para ajustar" id="part">${current().slice(0,3).map((p,i)=>`<option value="${i}" ${part===i?'selected':''}>${p.name}</option>`).join('')}</select>
      <button data-fit="swap" class="small">${icon('RefreshCw')} Trocar</button>${tool('toggle-layer','Exibir ou ocultar peça','Eye')}</div>
      <small id="hint"></small><div class="split"><label>Escala<input type="range" min="50" max="180" id="scale"></label>
        <label>Largura<input type="range" min="55" max="165" id="width"></label></div>
      <details class="fine"><summary>Ajuste fino</summary>
        <div class="split"><label>Horizontal<input id="dx" type="range" min="-50" max="50"></label><label>Vertical<input id="dy" type="range" min="-70" max="70"></label></div>
        <label>Rotação<input type="range" id="turn" min="-45" max="45"></label></details>
      <button class="revert" data-fit="reset-piece">${icon('RotateCcw')} Restaurar ajuste da peça</button></div>
      <div class="split"><button class="small" data-fit="save">${icon('Download')} Salvar</button>
      <button class="small" data-fit="share">${icon('Share2')} WhatsApp</button></div>
      <small>Salva ou compartilha somente o resultado, sem a faixa de comparação. Acessórios não entram na imagem.</small>
      <button class="primary" data-act="buy">${icon('ShoppingBag')} Levar look · ${Street.cash(Street.total(current()))}</button>
      <button class="small" data-fit="erase">Excluir foto</button></section></div>`,'fitting');
    dialog.querySelectorAll('[data-fit]:not([data-fit="erase"]),.adjust input,.adjust select').forEach(el=>el.disabled=true);
    try{
      const assets=await Promise.all(current().slice(0,3).map(cutout));
      if(generation!==id||!source||!$('#fit'))return;
      layers=[...StudioContour.material(source,model,assets),assets[2]];
      if(first)count();
      if(generation!==id||!source)return;
      StudioRender.available().then(enabled=>{
        if(enabled&&generation===id&&$('#render-mode'))renderOption(assets,id);
      });
      dialog.querySelectorAll('[data-fit],.adjust input,.adjust select').forEach(el=>el.disabled=false);
      const canvas=$('#fit');result=document.createElement('canvas');
      canvas.width=result.width=source.width;canvas.height=result.height=source.height;
      const sync=()=>{
        const m=marks[part];
        $('#hint').textContent=part===2?(m.visible?'Tênis: posição aproximada.':'Tênis oculto. Use o olho para ajustar o calçado manualmente.'):m.visible?'':'Peça oculta. Use o olho para mostrar.';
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
      canvas.onpointerdown=e=>{if(remote||request||!marks[part].visible)return;canvas.setPointerCapture(e.pointerId);drag={x:e.clientX,y:e.clientY,...{dx:marks[part].dx,dy:marks[part].dy}};};
      canvas.onlostpointercapture=()=>drag=null;
      canvas.onpointermove=e=>{
        if(!drag)return;
        marks[part].dx=clamp(drag.dx+(e.clientX-drag.x)/canvas.clientWidth,-.5,.5);
        marks[part].dy=clamp(drag.dy+(e.clientY-drag.y)/canvas.clientHeight,-.7,.7);sync();
      };
      sync();
    }catch{if(generation===id){erase();open('Imagem da peça indisponível. Tente novamente.');}}
  }
  function renderOption(assets,id){
    const panel=$('#render-mode');
    panel.innerHTML=`<details><summary>Gerar foto realista · IA 2K</summary>
      <p>Usa a foto original e as três peças, sem ajustes manuais. A FASHN apaga a entrada ao concluir (limpeza de segurança em até 24 h) e disponibiliza o resultado por 60 minutos. Registra parâmetros técnicos. Fechar não cancela um envio já iniciado.</p>
      <label class="consent"><input type="checkbox" id="send-ok">Autorizo enviar minha foto e o look à FASHN para esta geração.</label>
      <button class="primary" id="generate" disabled>Gerar uma foto</button></details>`;
    $('#send-ok').onchange=e=>$('#generate').disabled=!e.target.checked;
    $('#generate').onclick=async()=>{
      if(!$('#send-ok').checked||request||generation!==id)return;
      request=new AbortController();
      $('.local-tools').hidden=true;
      panel.textContent='Gerando a foto em alta definição…';
      try{
        const img=await StudioRender.run(source,assets,request.signal);
        if(generation!==id){img.close();return;}
        remote=img;
        $('#mode').textContent='Simulação com IA · FASHN';
        panel.innerHTML='<button class="outline" id="back-local">Voltar ao encaixe local</button>';
        $('#back-local').onclick=()=>stage();
        before=0;$('#compare').value=0;
        Street.track('render',current().slice(0,3));
        draw();
      }catch{
        if(generation===id){
          $('.local-tools').hidden=false;
          panel.textContent='Não recebi o resultado. Mantive a prévia local e não reenviei sua foto.';
        }
      }finally{if(generation===id)request=null;}
    };
  }
  function draw(){
    if(!source||!result||!$('#fit'))return;
    const w=source.width,h=source.height,ctx=result.getContext('2d');
    ctx.drawImage(remote||source,0,0,w,h);
    if(!remote)for(const i of [1,0,2]){
      const m=marks[i];if(!m.visible)continue;
      for(const pt of m.feet||[m]){
        ctx.save();
        // Never let a manual adjustment put clothing over the face.
        const top=Math.max(model.p[0].y,(model.neck.y+model.p[0].y)/2);
        ctx.beginPath();ctx.rect(0,top,w,h-top);ctx.clip();
        ctx.translate(pt.x+w*m.dx,pt.y+h*m.dy);
        ctx.rotate(m.turn*Math.PI/180);ctx.scale((pt.flip?-1:1)*m.scale*m.width,m.scale);
        if(m.feet){
          const height=pt.width*layers[i].height/layers[i].width;
          ctx.drawImage(layers[i],-pt.width/2,-height,pt.width,height);
        }else ctx.drawImage(layers[i],-pt.x,-pt.y);
        ctx.restore();
      }
    }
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
    let output=result;
    if(remote){
      output=document.createElement('canvas');output.width=remote.width;output.height=remote.height;
      output.getContext('2d').drawImage(remote,0,0);
    }
    const blob=await new Promise(done=>output.toBlob(done,'image/jpeg',.93));
    if(output!==result)output.width=output.height=0;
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
    if(action==='swap'){result=null;swap(part,true);}
    if(action==='erase'||a.dataset.act==='erase-photo'){erase();open();say('Foto excluída do provador.');}
    if(action==='save'||action==='share')exportPhoto(action==='share');
  });
  window.Fitting={open};
})();
