// Optional offline build step. Normal gameplay does not need these packages.
import {NodeIO} from '@gltf-transform/core';
import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
import {flatten,join,dedup,prune,getBounds} from '@gltf-transform/functions';
import draco from 'draco3dgltf';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const folder=fileURLToPath(new URL('../public/assets/Drone/',import.meta.url));
const names=['Normal_Drone','Dji_M3E','DJI_M300','Normal_MannedDrone','XP_MannedDrone'];
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'draco3d.decoder':await draco.createDecoderModule()});
const primitiveCount=doc=>doc.getRoot().listMeshes().reduce((n,m)=>n+m.listPrimitives().length,0);
const triangles=doc=>doc.getRoot().listMeshes().reduce((n,m)=>n+m.listPrimitives().reduce((n,p)=>n+(p.getIndices()?.getCount()||p.getAttribute('POSITION').getCount())/3,0),0);
const records=[];
await fs.mkdir(path.join(folder,'optimized'),{recursive:true});
for(const name of names){
 const doc=await io.read(path.join(folder,name+'.glb'));
 const scene=doc.getRoot().listScenes()[0];
 const before={primitives:primitiveCount(doc),triangles:triangles(doc),bounds:getBounds(scene)};
 let constants=0,animated=0;
 for(const animation of doc.getRoot().listAnimations()){
  for(const channel of animation.listChannels()){
   const accessor=channel.getSampler().getOutput(),values=accessor.getArray(),stride=accessor.getElementSize();
   let changing=false;for(let i=stride;i<values.length;i++)if(Math.abs(values[i]-values[i%stride])>1e-7){changing=true;break;}
   if(changing){animated++;continue;}
   const target=channel.getTargetNode(),value=Array.from(values.slice(0,stride));
   const setter={translation:'setTranslation',rotation:'setRotation',scale:'setScale',weights:'setWeights'}[channel.getTargetPath()];
   if(!setter)throw Error('Unknown animation path');
   target[setter](value);channel.dispose();constants++;
  }
  if(!animation.listChannels().length)animation.dispose();
 }
 await doc.transform(dedup(),prune(),flatten(),join({keepNamed:false}),prune());
 // Decoded vertex data is retained as-is; never recompress, simplify, or resize.
 for(const ext of doc.getRoot().listExtensionsUsed())if(ext.extensionName==='KHR_draco_mesh_compression')ext.dispose();
 const after={primitives:primitiveCount(doc),triangles:triangles(doc),bounds:getBounds(scene),animatedChannels:doc.getRoot().listAnimations().reduce((n,a)=>n+a.listChannels().length,0)};
 if(before.triangles!==after.triangles)throw Error(name+': triangle count changed');
 for(const key of ['min','max'])for(let i=0;i<3;i++)if(Math.abs(before.bounds[key][i]-after.bounds[key][i])>1e-4)throw Error(name+': bounds changed');
 if(after.animatedChannels!==animated)throw Error(name+': animation lost');
 await io.write(path.join(folder,'optimized',name+'.glb'),doc);
 const record={name,before,after,constantChannelsRemoved:constants};records.push(record);console.log(JSON.stringify(record));
}
await fs.writeFile(path.join(folder,'optimized','build-report.json'),JSON.stringify(records,null,2)+'\n');
const manifestURL=new URL('../asset-manifest.json',import.meta.url);
const manifest=JSON.parse(await fs.readFile(manifestURL,'utf8'));
manifest.files=manifest.files.filter(item=>!item.path.startsWith('public/assets/Drone/optimized/'));
for(const name of [...names.map(name=>name+'.glb'),'build-report.json']){
 const info=await fs.stat(path.join(folder,'optimized',name));
 manifest.files.push({path:'public/assets/Drone/optimized/'+name,bytes:info.size});
}
manifest.files.sort((a,b)=>a.path.localeCompare(b.path));
await fs.writeFile(manifestURL,JSON.stringify(manifest,null,2)+'\n');
