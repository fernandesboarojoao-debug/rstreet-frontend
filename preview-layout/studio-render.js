(() => {
  const endpoint='/api/try-on';
  const encode=c=>c.toDataURL('image/jpeg',.92);
  async function available(){
    try{
      const r=await fetch(endpoint,{cache:'no-store',signal:AbortSignal.timeout(6000)});
      return r.ok&&(await r.json()).enabled===true;
    }catch{return false;}
  }
  function outfit(assets){
    const c=document.createElement('canvas');c.width=1300;c.height=1490;
    const ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);
    // One flat lay without UI, prices, extra accessories or overlapping products.
    const boxes=[[20,20,700,925],[740,20,540,1450],[20,990,700,480]];
    assets.forEach((img,i)=>{
      const [x,y,w,h]=boxes[i],scale=Math.min(w/img.width,h/img.height);
      ctx.drawImage(img,x+(w-img.width*scale)/2,y+(h-img.height*scale)/2,img.width*scale,img.height*scale);
    });
    return encode(c);
  }
  async function run(source,assets,signal){
    const response=await fetch(endpoint,{
      method:'POST',signal,redirect:'error',cache:'no-store',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({consent:true,id:crypto.randomUUID(),photo:encode(source),outfit:outfit(assets)})
    });
    if(!response.ok)throw Error('Geração indisponível');
    const {image}=await response.json();
    if(!image?.startsWith('data:image/jpeg;base64,'))throw Error('Imagem inválida');
    const blob=await fetchImage(image);
    return createImageBitmap(blob);
  }
  function fetchImage(image){
    const bytes=atob(image.split(',')[1]);
    const data=new Uint8Array(bytes.length);
    for(let i=0;i<bytes.length;i++)data[i]=bytes.charCodeAt(i);
    return new Blob([data],{type:'image/jpeg'});
  }
  window.StudioRender={available,run};
})();
