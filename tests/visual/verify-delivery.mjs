// Local QA only: reuse the real game and assets, but place mission targets at
// the launch station so the entire delivery/result/standby UI can be tested.
// No hardware bridge, UDP listener, or changes to the production mission plan.
import http from 'node:http';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {readFile,stat} from 'node:fs/promises';
import {createReadStream} from 'node:fs';
const root=fileURLToPath(new URL('../../',import.meta.url));
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json','.css':'text/css','.png':'image/png','.jpg':'image/jpeg','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer(async(req,res)=>{
 try{
  const route=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  if(route==='/src/missions.js'){
   res.writeHead(200,{'Content-Type':mime['.js'],'Cache-Control':'no-store'});
   return res.end("export {DEFAULT_SPAWN,missionPosition,chooseMission} from './missions-real.js';import {missionPlans as original,DEFAULT_SPAWN} from './missions-real.js';export const missionPlans=original.map(p=>({...p,...DEFAULT_SPAWN,name:'流程验证点 '+p.name}));");
  }
  if(route==='/'){
   let html=await readFile(path.join(root,'index.html'),'utf8');
   html=html.replace('<title>','<title>流程验证 · ').replace('校园应急配送模拟','流程验证 · 任务点临时置于起点');
   res.writeHead(200,{'Content-Type':mime['.html'],'Cache-Control':'no-store'});return res.end(html);
  }
  const relative=route==='/src/missions-real.js'?'/src/missions.js':route;
  const file=path.resolve(root,'.'+((relative.startsWith('/assets/')||relative.startsWith('/Cesium/'))?'/public':'')+relative);
  if(!file.startsWith(root)){res.writeHead(403);return res.end();}
  const info=await stat(file);if(!info.isFile())throw Error('not file');
  res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Content-Length':info.size,'Cache-Control':'no-store'});
  createReadStream(file).on('error',()=>res.destroy()).pipe(res);
 }catch{res.writeHead(404);res.end();}
});
const control=http.createServer((_req,res)=>{
 res.writeHead(200,{'Content-Type':'text/event-stream','Access-Control-Allow-Origin':'http://localhost:4210','Cache-Control':'no-cache'});
 const push=()=>res.write('data: '+JSON.stringify({connected:false,axes:[0,0,0,0],buttons:[],ageMs:0,dial:0})+'\n\n');
 push();const timer=setInterval(push,100);res.on('close',()=>clearInterval(timer));
});
server.listen(4210,'127.0.0.1',()=>console.log('流程验证 http://localhost:4210/（独立测试端口）'));
control.listen(4212,'127.0.0.1');
