// The local preview transfers material onto existing fabric. It cannot synthesize a new silhouette.
(() => {
  const clamp=(n,a,b)=>Math.max(a,Math.min(n,b));
  const mix=(a,b,t)=>a+(b-a)*clamp(t,0,1);
  const middle=(a,b)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2});
  const reject=reason=>({reason});
  async function locate(photo,active,progress){
    const {width:w,height:h}=photo;
    const {FilesetResolver,PoseLandmarker,ImageSegmenter}=await import('./pose/vision_bundle.mjs');
    const runtime=await FilesetResolver.forVisionTasks('./pose/wasm');
    if(!active())return;
    const options=modelAssetPath=>({baseOptions:{modelAssetPath,delegate:'CPU'},runningMode:'IMAGE'});
    const detector=await PoseLandmarker.createFromOptions(runtime,{...options('./pose/pose.task'),numPoses:2});
    let poses;
    try{if(!active())return;poses=detector.detect(photo).landmarks;}finally{detector.close();}
    if(poses.length>1)return reject('Há mais de uma pessoa na foto. Use uma foto individual.');
    if(!poses.length||[0,11,12,23,24,25,26,27,28,31,32].some(i=>{
      const p=poses[0][i];
      return p.visibility<.5||p.x<=0||p.x>=1||p.y<=0||p.y>=1;
    }))return reject('Não consegui ver o corpo inteiro. Inclua a cabeça e os dois pés, com espaço nas bordas.');
    const p=poses[0].map(a=>({x:a.x*w,y:a.y*h}));
    const neck=middle(p[11],p[12]),hip=middle(p[23],p[24]),foot=middle(p[27],p[28]);
    const span=p[11].x-p[12].x,torso=hip.y-neck.y,leg=foot.y-hip.y;
    if(torso<.125*h||span<.46*torso||Math.abs(neck.x-hip.x)>span*.45||
       Math.abs(p[11].y-p[12].y)>span*.29||p[23].x<=p[24].x)
      return reject('Fique de frente, com os ombros retos, mais perto da câmera.');
    if(leg<torso*1.12||p[27].x-p[28].x>span*1.65||p[27].x-p[28].x<span*.14||
       p[25].x<=p[26].x||[13,14].some(i=>Math.abs(p[i].x-neck.x)>span*1.03))
      return reject('Use uma pose mais natural, com braços relaxados e pés na largura dos ombros.');
    progress('Separando a roupa da pele e do fundo…');
    const segmenter=await ImageSegmenter.createFromOptions(runtime,{
      ...options('./pose/clothing.tflite'),outputCategoryMask:false,outputConfidenceMasks:true
    });
    let masks,cloth;
    try{
      if(!active())return;
      masks=segmenter.segment(photo);
      const mask=masks.confidenceMasks[4];
      if(mask.width!==w||mask.height!==h)throw Error('Máscara incompatível');
      cloth=mask.getAsFloat32Array().slice();
    }finally{masks?.close();segmenter.close();}
    const rgb=photo.getContext('2d').getImageData(0,0,w,h).data;
    // Locate the waist by looking for a sustained change in fabric around the hips.
    const strips=[];
    for(let y=Math.floor(hip.y-torso*.26);y<=hip.y+torso*.22;y++){
      let n=0,r=0,g=0,b=0;
      for(let x=Math.round(hip.x-span*.32);x<hip.x+span*.32;x++){
        const i=y*w+x;if(cloth[i]<.6)continue;
        n++;r+=rgb[i*4];g+=rgb[i*4+1];b+=rgb[i*4+2];
      }
      if(n>span*.22)strips.push({y,r:r/n,g:g/n,b:b/n});
    }
    let waist=Math.round(hip.y),best=35;
    const step=Math.max(2,Math.round(torso*.05));
    for(let i=step;i<strips.length-step;i++){
      const a=strips[i-step],b=strips[i+step],y=strips[i].y;
      const score=Math.hypot(a.r-b.r,a.g-b.g,a.b-b.b)-Math.abs(y-hip.y)*130/torso;
      if(score>best){best=score;waist=y;}
    }
    // Refine the hem per column. A straight split paints across a sloping waistband.
    const seam=new Int32Array(w).fill(waist);
    const delta=Math.max(1,Math.round(torso*.018));
    for(let x=Math.max(0,Math.floor(hip.x-span*.75));x<Math.min(w,hip.x+span*.75);x++){
      let bestScore=21;
      for(let y=Math.round(waist-torso*.13);y<waist+torso*.11;y++){
        const a=(y-delta)*w+x,b=(y+delta)*w+x;
        if(cloth[a]<.58||cloth[b]<.58)continue;
        const score=Math.hypot(...[0,1,2].map(k=>rgb[4*a+k]-rgb[4*b+k]))-Math.abs(y-waist)*200/torso;
        if(score>bestScore){bestScore=score;seam[x]=y;}
      }
    }
    const median=seam.map((y,x)=>{
      const values=seam.slice(Math.max(0,x-delta*2),x+delta*2+1).sort();
      return values[values.length>>1];
    });
    const smooth=median.map((_,x)=>{
      const values=median.subarray(Math.max(0,x-delta),x+delta+1);
      return Math.round(values.reduce((a,b)=>a+b,0)/values.length);
    });
    const start=Math.max(0,Math.round(neck.y-.33*torso)),end=Math.round(foot.y);
    const rows=[],counts=[0,0],light=[0,0];
    for(let y=start;y<end;y++){
      const slot=+(y>=waist),v=(y-(slot?waist:start))/(slot?end-waist:waist-start);
      const mid=slot?mix(hip.x,foot.x,v):mix(neck.x,hip.x,v);
      const radius=span*(slot ? .86 : mix(1,.74,(v-.52)/.26));
      let left=w,right=0;
      for(let x=Math.max(0,Math.floor(mid-radius));x<Math.min(w,mid+radius);x++){
        const i=y*w+x;if(cloth[i]<.5)continue;
        left=Math.min(left,x);right=x;counts[slot]++;
        light[slot]+=(rgb[4*i]+2*rgb[4*i+1]+rgb[4*i+2])/4;
      }
      if(right>left)rows.push({y,left,right,mid,v,slot});
    }
    if(counts[0]<span*torso*.39||counts[1]<span*leg*.29)
      return reject('Não consegui distinguir a camiseta e a calça. Tente uma foto bem iluminada com as duas peças visíveis.');
    return {rows,cloth,smooth,light:light.map((sum,i)=>sum/counts[i]),w,h,neck,hip,foot,span,waist,p};
  }
  function texture(image,slot){
    const {width:w,height:h}=image;
    const data=image.getContext('2d').getImageData(0,0,w,h).data;
    // Index the opaque fabric, ignoring the background and the gap between trouser legs.
    const lines=[];
    for(let y=0;y<h;y++){
      const indices=[];
      for(let x=0;x<w;x++){
        const offset=4*(y*w+x);
        // Sample inside the cutout in both axes, keeping white prints on dark shirts.
        const a=offset+3,pad=slot===0?8:4,dx=pad*4,dy=dx*w;
        if(x<pad||x>=w-pad||y<pad||y>=h-pad||data[a]<180)continue;
        if(data[a-dx]&&data[a+dx]&&data[a-dy]&&data[a+dy]&&
           data[a-dy-dx]&&data[a-dy+dx]&&data[a+dy-dx]&&data[a+dy+dx])indices.push(offset);
      }
      lines.push(indices);
    }
    return {data,lines};
  }
  function material(photo,model,images){
    const {w,h,rows,cloth,light,span,smooth,waist,hip,neck}=model;
    const rgb=photo.getContext('2d').getImageData(0,0,w,h).data;
    return images.slice(0,2).map((image,slot)=>{
      const {data,lines}=texture(image,slot);
      const layer=document.createElement('canvas');layer.width=w;layer.height=h;
      const ctx=layer.getContext('2d'),out=ctx.createImageData(w,h);
      for(const row of rows){
        if(row.slot!==slot&&Math.abs(row.y-waist)>(hip.y-neck.y)*.15)continue;
        const {left,right,mid,y,v}=row;
        const rel=row.slot!==slot?(slot?0:1):v;
        const indices=lines[Math.round((.04+.91*rel)*(lines.length-1))];
        if(!indices.length)continue;
        // Prevent a hand over the shirt from stretching the chest print sideways.
        const half=Math.max((right-left)/2,span*(slot ? .33 : .45));
        const center=clamp((right+left)/2,mid-span*.09,mid+span*.09);
        let L=Math.round(mid),R=L;
        if(slot&&v>.28&&row.slot===slot){
          while(L>left&&cloth[y*w+L]<.42)L--;
          while(R<right&&cloth[y*w+R]<.42)R++;
        }
        for(let x=left;x<=right;x++){
          const i=y*w+x,k=4*i;
          if(cloth[i]<.36||+(y>=smooth[x])!==slot)continue;
          let u=.5+(x-center)/(half*2);
          if(slot&&v>.28&&row.slot===slot){
            u=x>mid ? .5+.5*(x-R)/Math.max(1,right-R) : .5*(x-left)/Math.max(1,L-left);
          }
          const src=indices[Math.round(clamp(u,.015,.985)*(indices.length-1))];
          const tone=(rgb[k]+2*rgb[k+1]+rgb[k+2])/4;
          const fold=clamp((tone-light[slot])/(light[slot]+42),-.51,.22);
          for(let c=0;c<3;c++)out.data[k+c]=data[src+c]*(1+fold*.68)+fold*16;
          out.data[k+3]=255*clamp((cloth[i]-.36)*2.5,0,1);
        }
      }
      ctx.putImageData(out,0,0);return layer;
    });
  }
  window.StudioContour={locate,material};
})();
