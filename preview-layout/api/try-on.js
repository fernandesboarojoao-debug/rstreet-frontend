// Private preview only. No public activation switch, user-defined prompts, remote URLs or photo logs.
const { setTimeout: wait } = require('node:timers/promises');
const { createHash } = require('node:crypto');

function config(env) {
  const cap = Number(env.STUDIO_MAX_RENDERS);
  if (env.VERCEL_ENV !== 'preview' || env.STUDIO_PAID_PROVIDER !== 'fashn-max-2k' ||
      !env.STUDIO_FASHN_KEY || !env.STUDIO_QUOTA_TOKEN || !env.VERCEL_URL ||
      !/^https:\/\/[a-z0-9-]+\.upstash\.io$/.test(env.STUDIO_QUOTA_URL) ||
      !Number.isInteger(cap) || cap < 1 || cap > 20) return null;
  return {cap, host:env.VERCEL_URL, token:env.STUDIO_QUOTA_TOKEN, quota:env.STUDIO_QUOTA_URL, key:env.STUDIO_FASHN_KEY};
}

function jpeg(s,max) {
  if (typeof s !== 'string' || s.length > max || s.length < 400 ||
      !s.startsWith('data:image/jpeg;base64,/9j/') || !/^[a-zA-Z0-9+/]+=*$/.test(s.slice(23))) return false;
  const bytes=Buffer.from(s.slice(23),'base64');
  return bytes.at(-2)===255 && bytes.at(-1)===217;
}

// One atomic reservation for the entire private pilot. Never reset on redeploy or retry a charged POST.
async function reserve(cfg,id) {
  const script = `
    if redis.call("SISMEMBER",KEYS[1],ARGV[1]) == 1 then return 0 end
    if redis.call("SCARD",KEYS[1]) >= tonumber(ARGV[2]) then return 0 end
    return redis.call("SADD",KEYS[1],ARGV[1])`;
  const hash=createHash('sha256').update(id.toLowerCase()).digest('hex');
  const r=await fetch(cfg.quota,{
    method:'POST',redirect:'error',signal:AbortSignal.timeout(4500),
    headers:{Authorization:'Bearer '+cfg.token,'Content-Type':'application/json'},
    body:JSON.stringify(['EVAL',script,1,'rstreet:studio:pilot:v1',hash,cfg.cap])
  });
  return r.ok && (await r.json()).result===1;
}

async function fashn(key,photo,outfit) {
  const url='https://api.fashn.ai/v1/';
  const signal=AbortSignal.timeout(100000);
  const call=async (suffix,body)=>{
    const r=await fetch(url+suffix,{
      signal,redirect:'error',cache:'no-store',
      headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},
      ...(body?{method:'POST',body:JSON.stringify(body)}:{})
    });
    if(!r.ok)throw Error('Provider unavailable');
    return r.json();
  };
  const job=await call('run',{model_name:'tryon-max',inputs:{
    model_image:photo,product_image:outfit,return_base64:true,output_format:'jpeg',
    resolution:'2k',generation_mode:'quality',num_images:1,
    prompt:'Dress the same person in the entire flat lay: T-shirt worn untucked, trousers and sneakers on both feet. Match the fabric, color, graphic and logo of each item. Preserve the face, hands, body proportions, pose, framing, lighting and background.'
  }});
  if(!/^[a-zA-Z0-9_-]{5,160}$/.test(job.id||''))throw Error('No job');
  while(!signal.aborted){
    await wait(2500,undefined,{signal});
    const jobState=await call('status/'+job.id);
    if(jobState.status==='completed'){
      const img=jobState.output?.[0];
      if(!jpeg(img,4200000))throw Error('Invalid image');
      return img;
    }
    if(!['starting','in_queue','processing'].includes(jobState.status))break;
  }
  throw Error('No output');
}

module.exports=async (req,res)=>{
  res.setHeader('Cache-Control','private, no-store');
  const cfg=config(process.env);
  const enabled=!!cfg && req.headers.host===cfg.host;
  if(req.method==='GET')return res.status(200).json({enabled});
  if(!enabled || req.method!=='POST' || req.headers.origin!=='https://'+cfg.host ||
     req.headers['sec-fetch-site']!=='same-origin')return res.status(403).json({enabled:false});
  if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']||'')||
     Number(req.headers['content-length'])>3900000)return res.status(413).json({ok:false});
  try{
    const {consent,id,photo,outfit}=req.body||{};
    if(consent!==true || typeof id!=='string' ||
       !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id) ||
       !jpeg(photo,2000000)||!jpeg(outfit,1800000))return res.status(400).json({ok:false});
    if(!await reserve(cfg,id))return res.status(429).json({ok:false});
    const image=await fashn(cfg.key,photo,outfit);
    return res.status(200).json({image});
  }catch{return res.status(502).json({ok:false});}
};
