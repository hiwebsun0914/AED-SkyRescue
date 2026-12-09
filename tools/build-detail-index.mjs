// Build a spatial index of the finest source tiles without copying geometry.
import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const folder=path.join(root,'public','assets','models');
const context={console,setTimeout,clearTimeout};context.global=context;vm.createContext(context);
vm.runInContext(await fs.readFile(path.join(root,'public','Cesium','Cesium.js'),'utf8'),context);
const C=context.Cesium,tiles=new Map(),seen=new Set();
async function readTiles(file,parent){
 const resolved=path.resolve(file);if(seen.has(resolved))return;seen.add(resolved);
 const data=JSON.parse(await fs.readFile(resolved,'utf8'));
 await walk(data.root,parent,path.dirname(resolved));
}
async function walk(node,parent,base){
 const matrix=node.transform?C.Matrix4.multiply(parent,C.Matrix4.fromArray(node.transform),new C.Matrix4()):parent;
 const uri=node.content?.uri||node.content?.url;
 if(uri){
  const file=path.resolve(base,uri);
  if(!file.startsWith(folder+path.sep))throw Error('Tile path leaves model directory');
  if(uri.endsWith('.json'))await readTiles(file,matrix);
  else if(uri.endsWith('.b3dm')&&!node.children?.length){
   const box=node.boundingVolume?.box,sphere=node.boundingVolume?.sphere;
   if(!box&&!sphere)throw Error('Unsupported bounding volume');
   const position=C.Matrix4.multiplyByPoint(matrix,new C.Cartesian3(...(box||sphere).slice(0,3)),new C.Cartesian3());
   const radius=box?Math.hypot(...box.slice(3)):sphere[3];
   const relative=path.relative(folder,file).replaceAll('\\','/'),info=await fs.stat(file);
   tiles.set(relative,{url:'/assets/models/'+relative,center:[position.x,position.y,position.z].map(n=>Math.round(n*100)/100),radius:Math.round(radius*100)/100,bytes:info.size,level:Number(relative.match(/_L(\d+)_/)?.[1]||0)});
  }
 }
 for(const child of node.children||[])await walk(child,matrix,base);
}
await readTiles(path.join(folder,'tileset.json'),C.Matrix4.IDENTITY);
const data={description:'Source leaf tile index; ECEF metres, geometry excluded.',tiles:[...tiles.values()]};
await fs.writeFile(path.join(root,'tile-detail-index.json'),JSON.stringify(data)+'\n');
console.log(`Indexed ${tiles.size} finest source tiles from ${seen.size} tileset JSON files.`);
