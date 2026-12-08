import {test} from 'node:test';
import assert from 'node:assert/strict';
import {GimbalCamera} from '../src/gimbal.js';
import {acceptInput,inputSnapshot} from '../src/bridge-state.mjs';
import {ControllerLink} from '../src/controller-link.js';
test('wheel moves continuously, holds on release, reverses, and clamps at horizon/nadir',()=>{
 const camera=new GimbalCamera();
 for(let i=0;i<100;i++)camera.update(-1,.05,2);assert.equal(camera.pitch(2),-90);
 camera.update(0,.1,2);camera.update(.03,.1,2);assert.equal(camera.pitch(2),-90);
 for(let i=0;i<100;i++)camera.update(1,.05,2);assert.equal(camera.pitch(2),0);
 camera.update(1,.1,2,{invert:true});assert.ok(camera.pitch(2)<0);
 const pitch=camera.pitch(2);camera.update(-1,.1,2,{enabled:false});assert.equal(camera.pitch(2),pitch);
 assert.equal(camera.pitch(0),-38);camera.reset();assert.equal(camera.pitch(2),-10);
});
test('bridge wheel values survive both transports and stale/disconnected values become zero',()=>{
 const packet=acceptInput({connected:true,axes:[0,0,0,0],dial:-.8},100);
 const link=new ControllerLink();link.ingest(inputSnapshot(packet,110),0);
 assert.equal(link.snapshot(10).dial,-.8);assert.equal(link.snapshot(700).dial,0);
 assert.equal(inputSnapshot(packet,800).dial,0);
 assert.equal(acceptInput({connected:false,axes:[0,0,0,0],dial:1}).dial,0);
 assert.equal(acceptInput({axes:[0,0,0,0],dial:NaN}).dial,0);
});
