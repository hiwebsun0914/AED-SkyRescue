import {test} from 'node:test';
import assert from 'node:assert/strict';
import {FlightGuide,FLIGHT_LESSONS} from '../src/flight-guide.js';
test('guide follows loading, inward gesture, release, climb and flight; reset replays',()=>{
 const g=new FlightGuide();assert.equal(g.phase({status:'loading'}),'loading');
 assert.equal(g.phase({status:'ready'}),'start');assert.equal(g.phase({status:'ready',armed:true}),'release');
 assert.equal(g.phase({status:'running',height:2.5}),'takeoff');
 assert.equal(g.phase({status:'running',height:3.9,blocked:true}),'hidden');
 assert.equal(g.phase({status:'running',height:3.9}),'takeoff');assert.equal(g.phase({status:'running',height:4}),'yaw-left');
 assert.equal(g.phase({status:'running',height:3}),'yaw-left');g.reset();assert.equal(g.phase({status:'ready'}),'start');
 assert.equal(g.phase({status:'running',height:3}),'takeoff');
});
test('directional lessons require signed, continuous input and neutral release between steps',()=>{
 const guide=new FlightGuide(),neutral={yaw:0,up:0,right:0,forward:0};
 const update=(controls,blocked=false)=>guide.update({status:'running',height:8,controls,dt:.05,blocked});
 for(const lesson of FLIGHT_LESSONS.filter(lesson=>lesson.axis!=='dial')){
  for(let i=0;i<12;i++)update(neutral);
  assert.equal(guide.phase({status:'running',height:8}),lesson.id);
  for(let i=0;i<20;i++)update({...neutral,[lesson.axis]:-lesson.sign});
  assert.equal(guide.lesson.id,lesson.id);
  for(let i=0;i<15;i++)update({...neutral,[lesson.axis]:lesson.sign});
  assert.notEqual(guide.lesson?.id,lesson.id);
 }
 for(let i=0;i<12;i++)update(neutral);
 assert.equal(guide.phase({status:'running',height:8}),'camera-up');
 guide.replay();assert.equal(guide.phase({status:'running',height:8}),'yaw-left');
 guide.skip();assert.equal(guide.phase({status:'running',height:8}),'hidden');
});
test('camera lessons use actual pitch movement, respect inversion, and do not accept angle limits',()=>{
 const guide=new FlightGuide(),neutral={yaw:0,up:0,right:0,forward:0};guide.index=6;
 let pitch=-38;
 const update=(dial=0,change=0)=>{pitch+=change;guide.update({status:'running',height:8,controls:neutral,dial,cameraPitch:pitch,dt:.05});};
 update();for(let i=0;i<12;i++)update(-1,0);assert.equal(guide.index,6);
 // Reversed hardware dial still counts when the camera really tilts up.
 for(let i=0;i<4;i++)update(-1,2);assert.equal(guide.index,7);
 for(let i=0;i<12;i++)update();
 for(let i=0;i<4;i++)update(1,-2);assert.equal(guide.index,8);
 for(let i=0;i<12;i++)update();assert.equal(guide.phase({status:'running',height:8}),'hidden');
});
test('paused or disconnected samples never complete a tutorial step',()=>{
 const g=new FlightGuide(),neutral={yaw:0,up:0,right:0,forward:0};
 g.update({status:'running',height:8,controls:neutral,dt:.05});
 for(let i=0;i<100;i++)g.update({status:'running',height:8,controls:{...neutral,yaw:-1},dt:.05,blocked:true});
 assert.equal(g.index,0);assert.equal(g.held,0);
});
test('switching camera views while holding the dial is not a camera lesson action',()=>{
 const g=new FlightGuide(),controls={yaw:0,up:0,right:0,forward:0};g.index=6;
 g.update({status:'running',height:8,controls,cameraPitch:-88,cameraMode:1,dt:.05});
 g.update({status:'running',height:8,controls,dial:1,cameraPitch:-10,cameraMode:2,dt:.05});
 assert.equal(g.index,6);assert.equal(g.held,0);
});
