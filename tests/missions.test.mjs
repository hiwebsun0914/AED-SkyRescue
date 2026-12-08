import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {DEFAULT_SPAWN,missionPlans,missionPosition,chooseMission} from '../src/missions.js';
test('all four supplied WGS84 destinations convert correctly and remain inside the flight boundary',()=>{
 assert.deepEqual(DEFAULT_SPAWN,{longitude:113.943480,latitude:22.800142});
 assert.deepEqual(missionPlans.map(p=>[p.name,p.longitude,p.latitude]),[
  ['校医院',113.943346,22.806724],['体育馆',113.945712,22.807732],
  ['东教学楼',113.952581,22.805824],['工学园',113.952198,22.802248]
 ]);
 assert.equal(new Set(missionPlans.map(p=>p.id)).size,4);
 const context={console,setTimeout,clearTimeout};context.global=context;vm.createContext(context);
 vm.runInContext(fs.readFileSync(new URL('../public/Cesium/Cesium.js',import.meta.url),'utf8'),context);
 const C=context.Cesium,box=JSON.parse(fs.readFileSync(new URL('../public/assets/models/tileset.json',import.meta.url))).root.boundingVolume.box;
 const enu=C.Transforms.eastNorthUpToFixedFrame(new C.Cartesian3(...box.slice(0,3)));
 const inverse=C.Matrix4.inverseTransformation(enu,new C.Matrix4());
 for(const point of missionPlans){
  const local=missionPosition(point,C,inverse,35);
  assert.ok(Math.hypot(local.x,local.y)<850);
  const geo=C.Cartographic.fromCartesian(C.Matrix4.multiplyByPoint(enu,local,new C.Cartesian3()));
  assert.ok(Math.abs(C.Math.toDegrees(geo.longitude)-point.longitude)<1e-9);
  assert.ok(Math.abs(C.Math.toDegrees(geo.latitude)-point.latitude)<1e-9);
 }
});
test('each random choice is one task and consecutive rounds avoid the same point',()=>{
 for(const previous of missionPlans){
  for(const r of [0,.1,.3,.5,.7,.9,.999999]){
   const selected=chooseMission(missionPlans,previous.id,()=>r);
   assert.ok(missionPlans.includes(selected));assert.notEqual(selected.id,previous.id);
  }
 }
 assert.equal(chooseMission([missionPlans[0]],missionPlans[0].id),missionPlans[0]);
 assert.equal(chooseMission([]),null);
});
