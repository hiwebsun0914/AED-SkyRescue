import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ViewStreaming,OrbitTransition} from '../src/view-streaming.js';
function setup(){
 const g=new ViewStreaming(),scheduler={requestsByServer:{}},tileset={maximumScreenSpaceError:.12,maximumMemoryUsage:2048};g.attach(scheduler,'http://localhost:4180');
 g.configureDevice({kind:'discrete',concurrency:4});
 const update=(now,more={})=>g.update({now,pitch:-38,heading:0,mode:0,tileset,...more});
 return {g,scheduler,tileset,update};
}
test('hardware loading keeps useful concurrency without fixed closed time windows',()=>{
 const {g,scheduler,update}=setup();g.notify(0);update(0,{ready:false});assert.equal(g.limit,2);
 update(16,{ready:false});assert.equal(g.limit,2);update(199,{ready:false});assert.equal(g.limit,2);
 update(600,{ready:false});assert.equal(g.limit,4);assert.equal(scheduler.requestsByServer['localhost:4180'],4);
});
test('decoder backlog stops issuing requests until it drains below the recovery threshold',()=>{
 const {g,update}=setup();update(0,{processing:8});assert.equal(g.limit,0);assert.equal(g.blocked,true);
 update(200,{processing:5});assert.equal(g.limit,0);update(400,{processing:2});assert.equal(g.blocked,false);assert.equal(g.limit,4);
});
test('slow frames temporarily reduce concurrency, then recover when frame pressure clears',()=>{
 const {g,update}=setup();update(0,{frameMs:100,ready:false});assert.equal(g.limit,2);
 for(let now=100;now<=1600;now+=100)update(now,{frameMs:8,ready:false});assert.equal(g.limit,4);
});
test('software renderer stays at one request while integrated graphics start with two',()=>{
 const {g,update}=setup();g.configureDevice({kind:'software',concurrency:1});update(0,{ready:false});assert.equal(g.limit,1);
 g.configureDevice({kind:'integrated',concurrency:2});update(10,{ready:false});assert.equal(g.limit,2);
});
test('look changes prioritize a preview, then return to full detail without changing cache or near precision',()=>{
 const {g,update,tileset}=setup();update(0);update(100,{pitch:-15});
 assert.equal(g.phase,'moving');assert.equal(g.allowPrefetch,false);assert.equal(tileset.immediatelyLoadDesiredLevelOfDetail,false);
 assert.equal(tileset.maximumScreenSpaceError,.12);assert.equal(tileset.maximumMemoryUsage,2048);
 update(700,{pitch:-15,ready:false});assert.equal(g.phase,'refining');
 update(1000,{pitch:-15});update(2000,{pitch:-15});assert.equal(g.phase,'steady');assert.equal(g.allowPrefetch,true);
 assert.equal(tileset.immediatelyLoadDesiredLevelOfDetail,true);assert.equal(tileset.progressiveResolutionHeightFraction,0);
});
test('view transition continues to hold the preview phase while the field of view expands',()=>{
 const {g,update}=setup();update(0);update(700,{transitioning:true});assert.equal(g.phase,'moving');
 update(1000);assert.equal(g.phase,'moving');assert.equal(g.allowPrefetch,false);
});
test('final target does not regress to a preview when fine refinement creates more pending work',()=>{
 const {g,update,tileset}=setup();g.notify(0);update(0,{ready:false});
 update(1500,{ready:false,pending:3});assert.equal(g.phase,'refining');assert.equal(g.finalDetail,true);assert.equal(tileset.immediatelyLoadDesiredLevelOfDetail,true);
 update(1700,{ready:false,pending:2,processing:2});assert.equal(tileset.foveatedScreenSpaceError,false);assert.equal(tileset.progressiveResolutionHeightFraction,0);
});
test('orbit view switches ease over 700ms and do not jump directly to the wide 580m view',()=>{
 const t=new OrbitTransition(),near={heading:0,pitch:-.66,range:95,zOffset:0},wide={heading:0,pitch:-1.53,range:580,zOffset:-20};
 t.sample(near,0,0);assert.equal(t.sample(wide,1,100).range,95);assert.equal(t.active,true);
 const middle=t.sample(wide,1,450);assert.ok(middle.range>95&&middle.range<580);
 assert.equal(t.sample(wide,1,800).range,580);assert.equal(t.active,false);
 t.sample(near,2,900);assert.equal(t.active,false);assert.equal(t.current.range,95);
});
