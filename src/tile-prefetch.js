export function nearbyTiles(tiles,position,lead=position,{radius=125,limit=24,budget=24*1048576}={}){
 const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
 const candidates=tiles.filter(tile=>tile.url.startsWith('/assets/models/')&&!tile.url.includes('..')&&tile.url.endsWith('.b3dm'))
  .map(tile=>({tile,score:Math.min(distance(tile.center,position),distance(tile.center,lead))-(tile.radius||0)}))
  .filter(item=>item.score<=radius).sort((a,b)=>a.score-b.score);
 let bytes=0;const result=[];
 for(const {tile}of candidates){if(result.length>=limit)break;if(bytes+tile.bytes>budget)continue;bytes+=tile.bytes;result.push(tile);}
 return result;
}
export class TilePrefetcher{
 constructor(fetcher=(...args)=>fetch(...args)){
  this.fetcher=fetcher;this.tiles=[];this.queue=[];this.active=0;this.seen=new Set();this.completed=0;this.failed=0;this.last=-Infinity;this.allowed=false;
 }
 async init(){try{const response=await this.fetcher('/tile-detail-index.json');if(response.ok)this.tiles=(await response.json()).tiles||[];}catch{}}
 update({now,position,lead=position,pending=0,suspended=false}){
  if(suspended){this.allowed=false;this.queue=[];this.last=-Infinity;return;}
  this.allowed=pending===0;
  if(!this.allowed)return;
  if(now-this.last>=2500){
   this.last=now;this.queue=nearbyTiles(this.tiles.filter(tile=>!this.seen.has(tile.url)),position,lead);
  }
  this.pump();
 }
 pump(){
  while(this.allowed&&this.active<2&&this.queue.length){
   const tile=this.queue.shift();if(this.seen.has(tile.url))continue;
   this.seen.add(tile.url);if(this.seen.size>512)this.seen.delete(this.seen.values().next().value);
   this.active++;
   this.fetcher(tile.url,{cache:'force-cache',priority:'low'}).then(async response=>{
    if(!response.ok)throw Error('Tile request failed');
    // Fully consume the response so the browser may reuse it for Cesium's
    // later GET. No decoded scene/model or second tile tree is retained.
    await response.arrayBuffer();this.completed++;
   }).catch(()=>{this.failed++;this.seen.delete(tile.url);}).finally(()=>{this.active--;this.pump();});
  }
 }
}
export async function waitForDetail(viewer,tileset,{timeout=18000}={}){
 const start=performance.now();let stable=0;
 while(performance.now()-start<timeout){
  viewer.scene.requestRender();await new Promise(resolve=>setTimeout(resolve,150));
  stable=tileset.tilesLoaded?stable+1:0;if(stable>=3)return true;
 }
 return false;
}
