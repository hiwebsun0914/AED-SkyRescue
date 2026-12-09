import {test} from 'node:test';
import assert from 'node:assert/strict';
import {applyQuality,AdaptiveQuality,qualityPresets} from '../src/quality.js';
const setup=()=>({viewer:{scene:{postProcessStages:{fxaa:{}},requestRender(){}}},tileset:{}});
test('smooth retains subpixel geometry and uses skip loading with a warm cache',()=>{
 const {viewer,tileset}=setup();const p=applyQuality(viewer,tileset,'smooth');
 assert.ok(p.error<1);assert.ok(tileset.maximumScreenSpaceError<1);assert.equal(tileset.skipLevelOfDetail,true);
 assert.equal(tileset.loadSiblings,false);assert.equal(tileset.cullRequestsWhileMoving,true);assert.ok(tileset.maximumMemoryUsage>=2048);
 assert.equal(tileset.immediatelyLoadDesiredLevelOfDetail,true);assert.equal(tileset.progressiveResolutionHeightFraction,0);assert.equal(tileset.foveatedScreenSpaceError,false);
 assert.equal(viewer.scene.requestRenderMode,true);assert.equal(viewer.scene.postProcessStages.fxaa.enabled,false);
});
test('adaptive resolution compensates SSE so near geometry stays equally detailed',()=>{
 const {viewer,tileset}=setup();applyQuality(viewer,tileset,'smooth');const a=new AdaptiveQuality();
 for(let now=0;now<=30000;now+=1500)a.update({viewer,tileset,key:'smooth',now,frameMs:40,moving:true});
 assert.equal(viewer.resolutionScale,.85);assert.ok(Math.abs(tileset.maximumScreenSpaceError/viewer.resolutionScale-qualityPresets.smooth.error)<1e-12);
 for(let now=31500;now<=45000;now+=1500)a.update({viewer,tileset,key:'smooth',now,frameMs:40,moving:false});
 assert.equal(viewer.resolutionScale,1);assert.equal(tileset.maximumScreenSpaceError,.12);
});
test('hysteresis avoids reacting to one slow sample, and native mode never supersamples',()=>{
 const {viewer,tileset}=setup();applyQuality(viewer,tileset,'smooth');const a=new AdaptiveQuality();
 a.update({viewer,tileset,key:'smooth',now:0,frameMs:40,moving:true});a.update({viewer,tileset,key:'smooth',now:1600,frameMs:40,moving:true});assert.equal(viewer.resolutionScale,1);
 applyQuality(viewer,tileset,'ultra');assert.equal(viewer.resolutionScale,1);
});
