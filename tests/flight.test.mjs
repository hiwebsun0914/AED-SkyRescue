import {test} from 'node:test';
import assert from 'node:assert/strict';
import {newFlight,stepFlight,axisValue,deliveryStatus,advanceDrop} from '../src/flight.js';
test('Mode 2 deadzone, reverse, center and saturation',()=>{
 assert.equal(axisValue(.07),0);assert.equal(axisValue(-1,0,.08,true),1);assert.equal(axisValue(.2,.2),0);assert.equal(axisValue(2),1);
});
test('north-facing forward and right commands use world north/east',()=>{
 let a=newFlight();for(let i=0;i<100;i++)stepFlight(a,{yaw:0,up:0,right:0,forward:1},.02);assert.ok(a.y>20);assert.equal(a.x,0);
 let b=newFlight();b.yaw=Math.PI/2;for(let i=0;i<100;i++)stepFlight(b,{yaw:0,up:0,right:0,forward:1},.02);assert.ok(b.x>20);assert.ok(Math.abs(b.y)<1e-10);
});
test('dropping requires continuous stable hover for 2.5 seconds',()=>{
 const s=newFlight(),t={x:0,y:0,z:0};assert.equal(deliveryStatus(s,t).ready,true);
 assert.equal(advanceDrop(s,t,true,2),false);assert.equal(advanceDrop(s,t,false,.1),false);assert.equal(s.hold,0);
 advanceDrop(s,t,true,2);assert.equal(advanceDrop(s,t,true,.6),true);
 s.vx=3;assert.equal(advanceDrop(s,t,true,3),false);assert.equal(s.hold,0);
 s.vx=0;s.z=11;assert.equal(deliveryStatus(s,t).ready,false);s.z=5;s.x=8;assert.equal(deliveryStatus(s,t).ready,false);
});
test('pause-length deltas cannot jump the aircraft and time never goes negative',()=>{
 const s=newFlight();s.time=.01;stepFlight(s,{yaw:0,up:1,right:0,forward:1},20);assert.equal(s.time,0);assert.ok(s.y<1);assert.ok(s.battery>=0);
});
test('controller dropout holds position against momentum and wind while mission time continues',()=>{
 const s=newFlight({x:11,y:-20,z:30});Object.assign(s,{vx:12,vy:-7,vz:-3,yaw:.8,hold:2});
 const before={...s};
 for(let i=0;i<40;i++)stepFlight(s,{yaw:1,up:-1,right:1,forward:1},.05,{hover:true,wind:true});
 for(const key of ['x','y','z','yaw','travel'])assert.equal(s[key],before[key]);
 for(const key of ['vx','vy','vz','hold'])assert.equal(s[key],0);
 assert.ok(Math.abs(s.time-(before.time-2))<1e-8);assert.ok(s.battery<before.battery);
 // Reconnection resumes the same mission without a reset or resume action.
 stepFlight(s,{yaw:0,up:1,right:0,forward:1},.05,{hover:false});
 assert.ok(s.z>before.z);assert.ok(s.time<before.time-2);assert.ok(s.vy>0);
});
