import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {nearbyTiles,TilePrefetcher} from '../src/tile-prefetch.js';
test('spatial index contains source leaf files in ECEF, with bounded nearby selection',()=>{
 const index=JSON.parse(fs.readFileSync(new URL('../tile-detail-index.json',import.meta.url),'utf8'));
 assert.equal(index.tiles.length,4669);
 const near=nearbyTiles(index.tiles,[-2388013.5,5376125,2456639.25]);
 assert.ok(near.length>0&&near.length<=24);assert.ok(near.reduce((n,t)=>n+t.bytes,0)<=24*1048576);
 for(const tile of near){assert.ok(Math.hypot(...tile.center)>6e6);assert.ok(fs.existsSync(new URL('../public'+tile.url,import.meta.url)));}
});
test('prediction selects tiles ahead and obeys count, byte and path limits',()=>{
 const tile=(name,x,bytes=100)=>({url:'/assets/models/'+name+'.b3dm',center:[x,0,0],radius:0,bytes});
 const list=[tile('near',0),tile('ahead',200),tile('far',1000),{...tile('bad',0),url:'/other/file.b3dm'}];
 const selected=nearbyTiles(list,[0,0,0],[200,0,0],{radius:25,limit:2,budget:200});
 assert.deepEqual(selected.map(t=>t.url),['/assets/models/near.b3dm','/assets/models/ahead.b3dm']);
 assert.equal(nearbyTiles(list,[0,0,0],[200,0,0],{radius:25,limit:2,budget:150}).length,1);
});
test('prefetch waits for current-view downloads, limits concurrency to two, and reuses HTTP cache',async()=>{
 const active=[],calls=[];
 const fetcher=(url,options)=>{calls.push({url,options});return new Promise(resolve=>active.push(()=>resolve({ok:true,arrayBuffer:async()=>new ArrayBuffer(0)})));};
 const p=new TilePrefetcher(fetcher);p.tiles=Array.from({length:4},(_,i)=>({url:`/assets/models/t${i}.b3dm`,center:[i,0,0],radius:0,bytes:100}));
 p.update({now:0,position:[0,0,0],pending:1});assert.equal(calls.length,0);
 p.update({now:3000,position:[0,0,0],pending:0});assert.equal(calls.length,2);
 assert.equal(calls[0].options.cache,'force-cache');
 p.update({now:3100,position:[0,0,0],pending:1});active.shift()();active.shift()();await new Promise(resolve=>setImmediate(resolve));
 assert.equal(p.completed,2);assert.equal(calls.length,2);
 p.update({now:3200,position:[0,0,0],pending:0});assert.equal(calls.length,4);
 active.shift()();active.shift()();await new Promise(resolve=>setImmediate(resolve));assert.equal(p.completed,4);
});
test('later batches continue past already prefetched nearest tiles',async()=>{
 const urls=[];const p=new TilePrefetcher(async url=>{urls.push(url);return {ok:true,arrayBuffer:async()=>new ArrayBuffer(0)};});
 p.tiles=Array.from({length:30},(_,i)=>({url:`/assets/models/t${i}.b3dm`,center:[i,0,0],radius:0,bytes:100}));
 p.update({now:0,position:[0,0,0]});await new Promise(resolve=>setImmediate(resolve));assert.equal(p.completed,24);
 p.update({now:3000,position:[0,0,0]});await new Promise(resolve=>setImmediate(resolve));assert.equal(p.completed,30);assert.equal(new Set(urls).size,30);
});
test('camera movement suspension discards obsolete queued prefetch work',()=>{
 const p=new TilePrefetcher(async()=>({ok:true,arrayBuffer:async()=>new ArrayBuffer(0)}));p.queue=[{url:'stale'}];p.allowed=true;
 p.update({now:0,position:[0,0,0],suspended:true});assert.equal(p.allowed,false);assert.equal(p.queue.length,0);assert.equal(p.last,-Infinity);
});
