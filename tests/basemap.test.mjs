import {test} from 'node:test';
import assert from 'node:assert/strict';
import {installBasemap} from '../src/basemap.js';
function setup({reject=false,pending=false}={}){
 let satellite,resolve;const layers=[],messages=[],scheduler={requestsByServer:{}};
 class Local{constructor(options){this.options=options;this.readyPromise=Promise.resolve();}}
 class Satellite{
  constructor(options){this.options=options;satellite=this;this.handlers=[];this.errorEvent={addEventListener:fn=>this.handlers.push(fn)};this.readyPromise=reject?Promise.reject(Error('offline')):pending?new Promise(r=>resolve=r):Promise.resolve();}
  requestImage(){return this.response;}
 }
 const C={TileMapServiceImageryProvider:Local,ArcGisMapServerImageryProvider:Satellite,RequestScheduler:scheduler};
 const viewer={scene:{requestRender(){}},imageryLayers:{addImageryProvider:provider=>{layers.push(provider);return {provider};}}};
 const state=installBasemap(C,viewer,text=>messages.push(text));
 return {state,layers,messages,scheduler,get satellite(){return satellite;},resolve:()=>resolve?.()};
}
test('local earth is installed immediately while online metadata is still pending',async()=>{
 const s=setup({pending:true});assert.equal(s.layers.length,1);assert.equal(s.layers[0].options.maximumLevel,2);
 assert.ok(s.layers[0].options.url.includes('NaturalEarthII'));assert.equal(s.state.status,'local');
 assert.equal(s.scheduler.requestsByServer['services.arcgisonline.com:443'],2);
 s.resolve();await s.state.ready;assert.equal(s.layers.length,2);assert.equal(s.satellite.options.enablePickFeatures,false);
});
test('satellite state is confirmed by a real image and keeps the offline layer below it',async()=>{
 const s=setup();await s.state.ready;const image={width:256,height:256};s.satellite.response=Promise.resolve(image);
 assert.equal(await s.satellite.requestImage(0,0,0),image);assert.equal(s.state.hasSatellite,true);assert.equal(s.state.status,'satellite');assert.equal(s.layers.length,2);
});
test('offline metadata falls back without rejecting campus initialization',async()=>{
 const s=setup({reject:true});await s.state.ready;assert.equal(s.layers.length,1);assert.equal(s.state.status,'local');assert.ok(s.messages.at(-1).includes('本地全球底图'));
});
test('request throttling signal and image failures remain compatible with Cesium',async()=>{
 const s=setup();await s.state.ready;assert.equal(s.satellite.requestImage(0,0,0),undefined);
 s.satellite.response=Promise.reject(Error('tile unavailable'));await assert.rejects(s.satellite.requestImage(0,0,0));
 const error={retry:true};s.satellite.handlers[0](error);assert.equal(error.retry,false);assert.equal(s.state.errors,1);
});
