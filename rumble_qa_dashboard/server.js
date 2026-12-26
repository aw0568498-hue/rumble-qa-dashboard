const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
const port = process.env.PORT || 3000;

function fetchUrl(target) {
  return new Promise((resolve0) => { let done=false; const resolve=(v)=>{if(!done){done=true;resolve0(v);}};
    let u;
    try { u = new URL(target); } catch (e) { return resolve({ ok:false, error:'Bad URL' }); }
    if (u.hostname !== 'rumble.com' && !u.hostname.endsWith('.rumble.com')) {
      return resolve({ ok:false, error:'Only rumble.com URLs allowed' });
    }
    const start = Date.now();
    const req = https.request(u, { method:'GET', headers:{'User-Agent':'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36','Accept':'text/html'} }, (r) => {
      let size=0, body='';
      r.on('data',(c)=>{ size+=c.length; if(body.length<400000) body+=c; if(size>800000){resolve({ok:r.statusCode>=200&&r.statusCode<400,status:r.statusCode,ms:Date.now()-start,bytes:size,body});req.destroy();} });
      r.on('end',()=>resolve({ ok:r.statusCode>=200&&r.statusCode<400, status:r.statusCode, ms:Date.now()-start, bytes:size, body }));
    });
    req.on('error',(e)=>resolve({ ok:false, error:String(e.message||e), ms:Date.now()-start }));
    req.setTimeout(15000,()=>req.destroy(new Error('timeout')));
    req.end();
  });
}

function parseVideos(text){
  const seen={}, out=[]; let m;
  const re=/(?:rumble\.com)?\/(v[0-9a-z]+)-([a-z0-9-]+)\.html/gi;
  while((m=re.exec(text))!==null){
    if(!seen[m[1]]){
      seen[m[1]]=1;
      const around=text.slice(Math.max(0,m.index-600), m.index+600);
      const img=(around.match(/https:\/\/[^"'\s]+\.(?:jpg|jpeg|png|webp)[^"'\s]*/i)||[])[0]||'';
      out.push({ id:m[1], title:m[2].replace(/-/g,' ').replace(/\b\w/g,c=>c.toUpperCase()),
        url:'https://rumble.com/'+m[1]+'-'+m[2]+'.html', thumb:img });
    }
  }
  return out;
}

http.createServer(async (req,res)=>{
  const u=new URL(req.url,'http://localhost');
  const json=(o)=>{res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify(o));};
  if(u.pathname==='/api/channel'){
    const r=await fetchUrl(u.searchParams.get('url')||'');
    if(!r.body) return json({ok:false,error:r.error||'Fetch failed',status:r.status||null,ms:r.ms||null,videos:[]});
    const videos=parseVideos(r.body);
    return json({ok:videos.length>0,status:r.status,ms:r.ms,videos,
      error:videos.length?'':'Rumble blocked direct fetch or no videos found. Use paste mode.'});
  }
  if(u.pathname==='/api/check'){
    const r=await fetchUrl(u.searchParams.get('url')||'');
    const title=r.body?((r.body.match(/<title>([^<]*)<\/title>/i)||[])[1]||'').trim():'';
    const player=r.body?/videoPlayer|player|embed/i.test(r.body):false;
    return json({ok:!!r.ok,status:r.status||null,ms:r.ms||null,bytes:r.bytes||0,title,player,error:r.error||''});
  }
  if(u.pathname==='/api/health') return json({ok:true,service:'rumble-qa-dashboard'});
  res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});res.end(html);
}).listen(port,()=>console.log('Rumble QA Dashboard on port '+port));
