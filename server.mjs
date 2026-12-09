import http from 'node:http';
import dgram from 'node:dgram';
import { createReadStream } from 'node:fs';
import { stat, realpath } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { acceptInput, inputSnapshot } from './src/bridge-state.mjs';
const root = path.dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.PORT || 4173);
const types = { '.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.glb':'model/gltf-binary','.b3dm':'application/octet-stream','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.wasm':'application/wasm','.xml':'application/xml' };
let bridge = { connected:false, axes:[0,0,0,0], buttons:[], time:0, message:'DJI 串口桥接正在启动' };
let serialChild;
const controlPort=port+2;
const udpPort=port+1;
const controlClients=new Set();
const controlServer=http.createServer((req,res)=>{
 const origin=req.headers.origin;
 if(origin){
  let allowed=false;try{const u=new URL(origin);allowed=['localhost','127.0.0.1'].includes(u.hostname)&&u.port===String(port);}catch{}
  if(!allowed){res.writeHead(403);return res.end();}
  res.setHeader('Access-Control-Allow-Origin',origin);res.setHeader('Vary','Origin');
 }
 if(req.url==='/stream'){
  res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-cache, no-transform','Connection':'keep-alive'});
  res.flushHeaders();res.write('retry: 1000\n\n');controlClients.add(res);
  let writable=true;
  const push=()=>{if(writable&&!res.destroyed)writable=res.write(`data: ${JSON.stringify(inputSnapshot(bridge))}\n\n`);};
  res.on('drain',()=>{writable=true;});push();
  const interval=setInterval(push,20);
  res.on('close',()=>{clearInterval(interval);controlClients.delete(res);});
 }else if(req.url==='/input'){
  res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(inputSnapshot(bridge)));
 }else{res.writeHead(404);res.end();}
});
controlServer.on('error',error=>console.error('独立输入服务启动失败：'+error.message));
const udp = dgram.createSocket('udp4');
udp.on('message', data => {
  try {
    const p = JSON.parse(data.toString());
    const next=acceptInput(p);
    if(next)bridge=next;
  } catch {}
});
udp.on('error', e => console.warn('输入桥接端口不可用：', e.message));
udp.bind(udpPort, '127.0.0.1');
const server = http.createServer(async (req,res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    if(url.pathname === '/api/input') {
      res.writeHead(200, {'Content-Type':'application/json','Cache-Control':'no-store'});
      return res.end(JSON.stringify(inputSnapshot(bridge)));
    }
    const pathname = decodeURIComponent(url.pathname);
    let file = path.resolve(root, '.' + (pathname==='/'?'/index.html':pathname));
    if(!(file.startsWith(root+path.sep))) {res.writeHead(403);return res.end();}
    if(pathname.startsWith('/Cesium/') || pathname.startsWith('/assets/')) file=path.join(root,'public',pathname);
    const resolved = await realpath(file);
    if(!resolved.startsWith(root+path.sep)) {res.writeHead(403);return res.end();}
    const info=await stat(resolved);
    if(!info.isFile()) throw Error('not a file');
    const cacheable = pathname.startsWith('/assets/') || pathname.startsWith('/Cesium/') || /\.(glb|b3dm|png|jpg)$/.test(file);
    const headers = {
      'Content-Type':types[path.extname(file)]||'application/octet-stream',
      'Cache-Control':cacheable?'public, max-age=86400':'no-cache',
      'Accept-Ranges':'bytes'
    };
    if(cacheable){
      const version = `"${info.size.toString(16)}-${info.mtimeMs.toString(16)}"`;
      headers.ETag = `W/${version}`;
      const validators = req.headers['if-none-match']?.split(',').map(tag=>tag.trim().replace(/^W\//,''));
      if((req.method==='GET'||req.method==='HEAD') && (validators?.includes(version)||validators?.includes('*'))){
        res.writeHead(304,headers);
        return res.end();
      }
    }
    let start=0,end=info.size-1, code=200;
    if(req.headers.range && !req.headers['if-range']) {
      const m=/^bytes=(\d+)-(\d*)$/.exec(req.headers.range);
      if(!m || (start=Number(m[1]))>=info.size || (end=m[2]?Number(m[2]):end)<start) {res.writeHead(416,{'Content-Range':`bytes */${info.size}`});return res.end();}
      end=Math.min(end,info.size-1);code=206;headers['Content-Range']=`bytes ${start}-${end}/${info.size}`;
    }
    headers['Content-Length']=end-start+1;res.writeHead(code,headers);
    if(req.method==='HEAD') return res.end();
    createReadStream(resolved,{start,end}).on('error',()=>res.destroy()).pipe(res);
  } catch { res.writeHead(404);res.end('Not found'); }
});
server.on('error',e=>{console.error(e.message);udp.close();process.exitCode=1;});
server.listen(port,'127.0.0.1',()=>{
 controlServer.listen(controlPort,'127.0.0.1',()=>console.log(`独立输入数据流 → http://localhost:${controlPort}/stream`));
 console.log(`中大校园 AED 投递训练 → http://localhost:${port}\n本地摇杆桥接：UDP 127.0.0.1:${udpPort}`);
 if(process.env.DJI_BRIDGE==='off')return;
 const args=['-u',path.join(root,'tools','dji_serial_bridge.py'),'--udp-port',String(udpPort)];
 if(process.env.DJI_COM)args.push('--port',process.env.DJI_COM);
 serialChild=spawn(process.env.DJI_PYTHON||'python',args,{cwd:root,windowsHide:true,stdio:['ignore','pipe','pipe']});
 serialChild.stdout.on('data',data=>process.stdout.write('[DJI] '+data));
 serialChild.stderr.on('data',data=>process.stderr.write('[DJI] '+data));
 serialChild.on('error',error=>{bridge={...bridge,connected:false,serialOpen:false,message:'无法启动 Python：'+error.message};console.warn(bridge.message);});
 serialChild.on('exit',code=>{bridge={...bridge,connected:false,serialOpen:false,axes:[0,0,0,0],buttons:[],message:`DJI 桥接已退出 (${code})。请检查 Python / pyserial，重启游戏服务。`};});
});
function cleanup(){for(const res of controlClients)res.destroy();controlServer.close();if(serialChild&&!serialChild.killed)serialChild.kill();}
process.on('exit',cleanup);
for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>{cleanup();server.close();udp.close();process.exit(0);});
