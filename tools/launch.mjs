import {spawn} from 'node:child_process';
import {access} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {browserArguments} from './browser-launch.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const port=Number(process.env.PORT||4173),url=`http://localhost:${port}/`;
const browserOnly=process.argv.includes('--browser-only');
async function service(){
 try{const r=await fetch(url,{signal:AbortSignal.timeout(1200)});return r.ok&&(await r.text()).includes('<title>中大校园 AED 投递训练');}catch{return false;}
}
async function executable(){
 const paths=[
  path.join(process.env['ProgramFiles(x86)']||'C:/Program Files (x86)','Microsoft/Edge/Application/msedge.exe'),
  path.join(process.env.ProgramFiles||'C:/Program Files','Microsoft/Edge/Application/msedge.exe'),
  path.join(process.env.ProgramFiles||'C:/Program Files','Google/Chrome/Application/chrome.exe')
 ];
 for(const candidate of paths)try{await access(candidate);return candidate;}catch{}
 throw Error('Microsoft Edge or Google Chrome was not found.');
}
let serverChild;
try{
 if(!await service()){
  if(browserOnly)throw Error('Start the game service first using the normal launcher.');
  serverChild=spawn(process.execPath,[path.join(root,'server.mjs')],{cwd:root,env:process.env,stdio:'inherit',windowsHide:true});
  let exited=false;serverChild.on('exit',()=>{exited=true;});
  let ready=false;
  for(let i=0;i<40&&!exited;i++){if(await service()){ready=true;break;}await new Promise(resolve=>setTimeout(resolve,250));}
  if(!ready)throw Error('Game service did not start. Check the port and console output.');
 }else console.log('Using the existing AED-SkyRescue service.');
 const binary=await executable();
 const child=spawn(binary,browserArguments(root,url),{cwd:root,detached:true,stdio:'ignore',windowsHide:false});
 await new Promise((resolve,reject)=>{child.once('spawn',resolve);child.once('error',reject);});child.unref();
 console.log('Opened dedicated high-performance browser:',url);
 console.log('Check the actual graphics device in the in-game settings.');
 if(serverChild&&serverChild.exitCode===null)await new Promise(resolve=>serverChild.once('exit',resolve));
}catch(error){console.error(error.message);process.exitCode=1;}
