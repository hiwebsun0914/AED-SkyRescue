import {test} from 'node:test';
import assert from 'node:assert/strict';
import {StartGesture} from '../src/start-gesture.js';
const corners={yaw:1,up:-1,right:-1,forward:-1};
const neutral={yaw:0,up:0,right:0,forward:0};
const update=(g,c,now,options={})=>g.update(c,{enabled:true,connected:true,now,...options});
function hold(g,from=0){for(let now=from;now<=from+1000;now+=50)assert.equal(update(g,corners,now),false);}
test('inward-down corners arm after one second and only start when both sticks center',()=>{
 const g=new StartGesture();hold(g);assert.equal(g.armed,true);
 assert.equal(update(g,corners,1050),false);
 assert.equal(update(g,{...neutral,up:-1},1100),false);
 assert.equal(update(g,neutral,1150),true);assert.equal(update(g,neutral,1200),false);
});
test('wrong direction, partial hold and interrupted hold never start',()=>{
 const g=new StartGesture();
 for(let now=0;now<2000;now+=50)update(g,{...corners,right:1},now);
 assert.equal(g.armed,false);
 update(g,corners,2000);update(g,corners,2200);update(g,neutral,2250);
 assert.equal(g.armed,false);assert.equal(update(g,neutral,2300),false);
 hold(g,2400);assert.equal(update(g,neutral,3450),true);
});
test('disconnect, input gap, settings and active flight clear a pending start',()=>{
 for(const reason of [{connected:false},{enabled:false}]){
  const g=new StartGesture();hold(g);update(g,corners,1050,reason);
  assert.equal(update(g,neutral,1100),false);assert.equal(g.armed,false);
 }
 const g=new StartGesture();hold(g);assert.equal(update(g,neutral,2000),false);
 assert.equal(g.armed,false);
});
