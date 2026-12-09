import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {FlightAttitude,modelOrientation} from '../src/attitude.js';
const settled=(vx,vy,yaw=0)=>{
 const a=new FlightAttitude(),s={vx,vy,yaw};for(let i=0;i<60;i++)a.update(s,.05);return a;
};
test('forward/back pitch and left/right bank have opposite signs, never one fixed lean',()=>{
 const forward=settled(0,12),back=settled(0,-12),left=settled(-12,0),right=settled(12,0);
 assert.ok(forward.pitch<-.05);assert.ok(back.pitch>.05);assert.equal(forward.roll,0);assert.equal(back.roll,0);
 assert.ok(left.roll<-.05);assert.ok(right.roll>.05);assert.equal(left.pitch,0);assert.equal(right.pitch,0);
 const diag=settled(10,10);assert.ok(diag.pitch<0&&diag.roll>0);
});
test('attitude follows aircraft axes after turning and levels smoothly on hover',()=>{
 const forward=settled(12,0,Math.PI/2);assert.ok(forward.pitch<0);assert.ok(Math.abs(forward.roll)<1e-10);
 const yawOnly=settled(0,0,1);assert.equal(yawOnly.pitch,0);assert.equal(yawOnly.roll,0);
 const a=settled(12,0);for(let i=0;i<80;i++)a.update({vx:0,vy:0,yaw:0},.05,{hold:true});
 assert.ok(Math.abs(a.roll)<1e-8);assert.ok(Math.abs(a.pitch)<1e-8);
});
test('real Cesium quaternion leans world up in the travel direction regardless of mesh heading offset',()=>{
 const ctx={console,setTimeout,clearTimeout};ctx.global=ctx;vm.createContext(ctx);
 vm.runInContext(fs.readFileSync(new URL('../public/Cesium/Cesium.js',import.meta.url),'utf8'),ctx);
 const C=ctx.Cesium,position=C.Cartesian3.fromDegrees(113.950584,22.800310,40),enu=C.Transforms.eastNorthUpToFixedFrame(position);
 const inverse=C.Matrix4.inverseTransformation(enu,new C.Matrix4());
 for(const [vx,vy,yaw]of [[0,12,0],[0,-12,0],[12,0,0],[-12,0,0],[12,0,Math.PI/2],[0,-12,Math.PI/2]]){
  for(const headingOffset of [0,90,180,-90]){
   const a=settled(vx,vy,yaw),q=modelOrientation(C,position,{yaw},a,headingOffset);
   const rotation=C.Matrix3.fromQuaternion(q),up=C.Matrix3.multiplyByVector(rotation,C.Cartesian3.UNIT_Z,new C.Cartesian3());
   const local=C.Matrix4.multiplyByPointAsVector(inverse,up,new C.Cartesian3());
   assert.ok(local.x*vx+local.y*vy>0,'thrust-up vector must lean in the requested travel direction');
  }
 }
});
