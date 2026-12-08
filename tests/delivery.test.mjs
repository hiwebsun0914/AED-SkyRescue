import {test} from 'node:test';
import assert from 'node:assert/strict';
import {newFlight,stepFlight,advanceDrop} from '../src/flight.js';
import {deliveryView,dropPressed} from '../src/delivery.js';
test('delivery button distinguishes out of range, alignment, ready and active states',()=>{
 const s=newFlight(),target={x:100,y:0,z:0},options={running:true};
 assert.equal(deliveryView(s,target,options).state,'outside');
 s.x=100;s.z=20;assert.equal(deliveryView(s,target,options).state,'align');
 s.z=5;s.vx=4;assert.equal(deliveryView(s,target,options).state,'align');
 s.vx=0;const ready=deliveryView(s,target,options);assert.equal(ready.state,'ready');assert.equal(ready.disabled,false);
 assert.equal(deliveryView(s,target,{...options,active:true}).state,'active');
 assert.equal(deliveryView(s,target,{...options,offline:true}).disabled,true);
 assert.equal(deliveryView(s,target,{...options,paused:true}).disabled,true);
});
test('keyboard E is ignored in controller mode and physical button is edge triggered',()=>{
 assert.equal(dropPressed({source:'bridge',keyboard:true}).trigger,false);
 assert.equal(dropPressed({source:'gamepad',keyboard:true}).trigger,false);
 assert.equal(dropPressed({source:'keyboard',keyboard:true}).trigger,true);
 assert.equal(dropPressed({source:'bridge',remote:true}).trigger,true);
 assert.equal(dropPressed({source:'bridge',remote:true,previous:true}).trigger,false);
 assert.equal(dropPressed({source:'keyboard',remote:true}).trigger,false);
});
test('one delivery action maintains position and completes progress without holding a key',()=>{
 const s=newFlight(),target={x:0,y:0,z:0};let complete=false;
 for(let i=0;i<51;i++){
  stepFlight(s,{yaw:1,up:-1,right:1,forward:1},.05,{positionHold:true,wind:true});
  complete=advanceDrop(s,target,true,.05);
 }
 assert.equal(complete,true);assert.equal(s.x,0);assert.equal(s.y,0);assert.equal(s.z,2.5);assert.equal(s.yaw,0);assert.ok(s.time<300);
});
