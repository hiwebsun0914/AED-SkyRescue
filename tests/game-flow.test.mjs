import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import * as flightApi from '../src/flight.js';
import * as deliveryApi from '../src/delivery.js';
import * as missionsApi from '../src/missions.js';
import * as qualityApi from '../src/quality.js';
import {ControllerLink} from '../src/controller-link.js';
import {StartGesture} from '../src/start-gesture.js';
import {GimbalCamera} from '../src/gimbal.js';
import {FlightGuide,FLIGHT_LESSONS} from '../src/flight-guide.js';
import {TilePrefetcher} from '../src/tile-prefetch.js';
import {ViewStreaming,OrbitTransition} from '../src/view-streaming.js';
import {FlightAttitude} from '../src/attitude.js';

// Run the production page handlers, rather than a second implementation of
// the mission state machine. DOM IDs remain strict so selector/ID mixups fail.
class Element {
 constructor(tag='div'){this.tag=tag;this.children=[];this.style={};this.dataset={};this.classList={add(){},remove(){}};this.open=false;this.textContent='';}
 append(...nodes){this.children.push(...nodes);}
 replaceChildren(...nodes){this.children=nodes;}
 querySelector(tag){return this.children.find(c=>c?.tag===tag)||null;}
 addEventListener(){}
 closest(){return this;}
 close(){this.open=false;}
 showModal(){this.open=true;}
 getContext(){return new Proxy({},{get:(_t,key)=>()=>{}});}
}
function game({regressSelector=false}={}){
 const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
 const nodes=new Map([...html.matchAll(/id="([^"]+)"/g)].map(m=>[m[1],new Element()]));
 const document={hidden:false,body:new Element(),getElementById:id=>nodes.get(id)||null,createElement:tag=>new Element(tag),addEventListener(){},
  querySelector:selector=>selector==='#stops li'?nodes.get('stops').children[0]:null,
  querySelectorAll:selector=>selector==='#stops li'?nodes.get('stops').children:[]};
 const storage=new Map([['skyrescue-settings',JSON.stringify({source:'keyboard',djiIntegrated:true,scenarioVersion:3})]]);
 const errors=[];let time=0,frames=0;
 class Cartesian3 {constructor(x=0,y=0,z=0){Object.assign(this,{x,y,z});}}
 const C={Cartesian3,Math:{toRadians:v=>v*Math.PI/180},HeadingPitchRange:class {constructor(heading,pitch,range){Object.assign(this,{heading,pitch,range});}},Matrix4:{IDENTITY:{},multiplyByPoint:(_m,p)=>p}};
 const context={...flightApi,...deliveryApi,...missionsApi,...qualityApi,ControllerLink,StartGesture,GimbalCamera,FlightGuide,FLIGHT_LESSONS,TilePrefetcher,ViewStreaming,OrbitTransition,FlightAttitude,streamController:()=>{},
  document,navigator:{getGamepads:()=>[]},window:{Cesium:C,addEventListener(){}},
  console:{error:(...args)=>errors.push(args)},performance:{now:()=>time},requestAnimationFrame:()=>frames++,
  localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)}};
 vm.createContext(context);
 let source=fs.readFileSync(new URL('../src/main.js',import.meta.url),'utf8').replace(/^import .*;\r?\n/gm,'').replace('buildSettings();init();requestAnimationFrame(frame);','');
 if(regressSelector)source=source.replace("const stop=document.querySelector('#stops li');if(stop){stop.className='done';stop.querySelector('span').textContent='已送达';}","$('stops li').className='done';$('stops li span').textContent='已送达';");
 vm.runInContext(source+`\nthis.testGame={frame,requestDelivery,returnToStandby,start,readInput,updateCamera,gimbal,settings,controllerLink,
 setup(){home={x:0,y:0,z:0,markers:[]};missionPool=[{id:'A',name:'测试点 A',x:0,y:0,z:0,markers:[]},{id:'B',name:'测试点 B',x:10,y:0,z:0,markers:[]}];sites=[missionPool[0]];flight=newFlight(home);status='running';paused=false;inputHover=false;tilesReady=true;enu={};drone={};viewer={scene:{sampleHeightSupported:false},camera:{lookAt(){},lookAtTransform(){},setView(){}}};tileset={tilesLoaded:true,totalMemoryUsageInBytes:0};selectMission(false);sites=[missionPool[0]];overview=false;},
 snapshot(){return {status,targetIndex,score,deliveryActive,hold:flight.hold,time:flight.time,x:flight.x,y:flight.y,z:flight.z,overview};}};`,context);
 context.testGame.setup();
 return {api:context.testGame,nodes,errors,tick(ms){time+=ms;context.testGame.frame(time);},get frames(){return frames;}};
}
test('the previous DOM selector bug is reproduced by a full delivery-to-result run',()=>{
 const g=game({regressSelector:true});g.api.requestDelivery();
 for(let i=0;i<60;i++)g.tick(50);
 assert.ok(g.errors.length>0);assert.equal(g.api.snapshot().status,'error');
});
test('one delivery shows success, keeps rendering, then returns to standby and can restart',()=>{
 const g=game();g.api.requestDelivery();assert.equal(g.api.snapshot().deliveryActive,true);
 for(let i=0;i<51;i++)g.tick(50);
 assert.deepEqual(g.errors,[]);assert.equal(g.api.snapshot().status,'success');
 assert.equal(g.api.snapshot().targetIndex,1);assert.equal(g.nodes.get('result').open,true);
 assert.equal(g.nodes.get('resultTitle').textContent,'投递训练完成');
 assert.equal(g.nodes.get('stops').children[0].className,'done');
 const frames=g.frames;g.tick(1000);assert.ok(g.frames>frames);
 for(let i=0;i<5;i++)g.tick(1000);
 assert.equal(g.api.snapshot().status,'ready');assert.equal(g.api.snapshot().time,300);
 assert.equal(g.api.snapshot().overview,true);assert.equal(g.nodes.get('result').open,false);
 assert.equal(g.nodes.get('startBtn').disabled,false);assert.equal(g.nodes.get('stage').textContent,'待命');
 g.api.start();assert.equal(g.api.snapshot().status,'running');assert.equal(g.nodes.get('stage').textContent,'1 / 1');
 assert.deepEqual(g.errors,[]);
});
test('return-to-standby button resets immediately without starting another task',()=>{
 const g=game();g.api.requestDelivery();for(let i=0;i<51;i++)g.tick(50);
 g.nodes.get('resultClose').onclick();assert.equal(g.api.snapshot().status,'ready');
 assert.equal(g.api.snapshot().deliveryActive,false);assert.equal(g.nodes.get('result').open,false);
});
test('production input handler drives camera from the bridge dial and freezes it on stale data',()=>{
 const g=game();g.api.settings.source='bridge';
 g.api.controllerLink.ingest({connected:true,serialOpen:true,ageMs:0,axes:[0,0,0,0],buttons:[],dial:-1},0);
 g.tick(50);assert.ok(g.api.gimbal.pitch(0)<-38);
 const pitch=g.api.gimbal.pitch(0);g.tick(650);assert.equal(g.api.gimbal.pitch(0),pitch);
 assert.deepEqual(g.errors,[]);
});
test('a stalled frame keeps the countdown on time without jumping the drone',()=>{
 const g=game();g.api.settings.source='bridge';
 g.api.controllerLink.ingest({connected:true,serialOpen:true,ageMs:0,axes:[0,0,1,0],buttons:[]},500);
 g.tick(500);
 const {x,time}=g.api.snapshot();
 assert.ok(x>0&&x<.5,`unexpected displacement: ${x} m`);
 assert.ok(Math.abs(time-299.5)<1e-9);
 assert.deepEqual(g.errors,[]);
});
