import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ControllerLink} from '../src/controller-link.js';
const frame=()=>({connected:true,serialOpen:true,ageMs:0,axes:[.5,0,0,0],buttons:[true]});
test('a transient transport error does not report an unplugged controller or refresh old axes',()=>{
 const link=new ControllerLink();link.ingest(frame(),0);link.transportError();
 assert.equal(link.snapshot(500).connected,true);assert.equal(link.snapshot(500).linked,true);
 const stale=link.snapshot(700);assert.equal(stale.connected,false);assert.equal(stale.linked,true);assert.equal(stale.delayed,true);
 assert.equal(stale.portOpen,true);assert.equal(stale.portKnown,false);
 assert.deepEqual(stale.axes,[0,0,0,0]);assert.deepEqual(stale.buttons,[]);
 link.ingest(frame(),800);assert.equal(link.snapshot(800).connected,true);assert.equal(link.snapshot(800).linked,true);
});
test('sustained transport silence is confirmed offline after the grace period',()=>{
 const link=new ControllerLink();link.ingest(frame(),100);
 assert.equal(link.snapshot(2099).linked,true);assert.equal(link.snapshot(2100).linked,false);
});
test('a real serial removal is immediate; port-open telemetry delay remains a distinct state',()=>{
 const link=new ControllerLink();link.ingest({...frame(),connected:false,serialOpen:true},100);
 assert.equal(link.snapshot(110).linked,true);assert.equal(link.snapshot(110).connected,false);
 link.ingest({...frame(),connected:false,serialOpen:false},200);
 assert.equal(link.snapshot(200).linked,false);assert.deepEqual(link.snapshot(200).axes,[0,0,0,0]);
});
test('fresh SSE heartbeats cannot disguise old UDP data',()=>{
 const link=new ControllerLink();link.ingest({...frame(),ageMs:3000},1000);
 assert.equal(link.snapshot(1000).linked,false);assert.equal(link.snapshot(1000).connected,false);
});
test('input freshness does not compare browser and server wall clocks',()=>{
 const link=new ControllerLink();link.ingest({...frame(),time:1},1000);
 assert.equal(link.snapshot(1100).connected,true);assert.equal(link.snapshot(1600).connected,false);
});
test('malformed stream data never renews the sample receipt time',()=>{
 const link=new ControllerLink();link.ingest(frame(),0);
 assert.equal(link.ingest({axes:[0,0,Infinity,0]},590),false);
 assert.equal(link.snapshot(600).connected,false);
});
