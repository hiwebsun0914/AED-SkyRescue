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
import {RescueAutopilot,rescueCorridors,planRescue} from '../src/rescue-autopilot.js';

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
 const context={...flightApi,...deliveryApi,...missionsApi,...qualityApi,ControllerLink,StartGesture,GimbalCamera,FlightGuide,FLIGHT_LESSONS,TilePrefetcher,ViewStreaming,OrbitTransition,FlightAttitude,RescueAutopilot,rescueCorridors,planRescue,streamController:()=>{},
  document,navigator:{getGamepads:()=>[]},window:{Cesium:C,addEventListener(){}},
  console:{error:(...args)=>errors.push(args)},performance:{now:()=>time},requestAnimationFrame:()=>frames++,
  localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)}};
 vm.createContext(context);
 let source=fs.readFileSync(new URL('../src/main.js',import.meta.url),'utf8').replace(/^import .*;\r?\n/gm,'').replace('buildSettings();init();requestAnimationFrame(frame);','');
 if(regressSelector)source=source.replace("const stop=document.querySelector('#stops li');if(stop){stop.className='done';stop.querySelector('span').textContent='已送达';}","$('stops li').className='done';$('stops li span').textContent='已送达';");
 vm.runInContext(source+`\nthis.testGame={frame,requestDelivery,requestTakeover,returnToStandby,start,readInput,updateCamera,gimbal,settings,controllerLink,autopilot,
 setup(){home={x:0,y:0,z:0,markers:[]};missionPool=[{id:'A',name:'测试点 A',x:350,y:500,z:0,markers:[]},{id:'B',name:'测试点 B',x:-300,y:600,z:0,markers:[]}];sites=[missionPool[0]];flight=newFlight(home);status='ready';paused=false;inputHover=false;tilesReady=true;enu={};drone={};viewer={scene:{sampleHeightSupported:false,requestRender(){}},camera:{lookAt(){},lookAtTransform(){},setView(){}}};tileset={tilesLoaded:true,totalMemoryUsageInBytes:0};selectMission(false);sites=[missionPool[0]];overview=true;},
 manual({landing=false}={}){status='running';overview=false;autopilot.phase='manual';if(landing){sites=[{...missionPool[0],x:0,y:0,z:0}];flight.z=.7;autopilot.descentSeen=true;}},
 snapshot(){return {status,phase:autopilot.phase,targetId:sites[0].id,targetIndex,score,hold:autopilot.landingHold,time:flight.time,x:flight.x,y:flight.y,z:flight.z,overview};}};`,context);
 context.testGame.setup();
 return {api:context.testGame,nodes,errors,tick(ms){time+=ms;context.testGame.frame(time);},get frames(){return frames;}};
}
test('the prior selector regression is caught by a complete manual landing-to-result run',()=>{
 const g=game({regressSelector:true});g.api.manual({landing:true});for(let i=0;i<35;i++)g.tick(50);
 assert.ok(g.errors.length>0);assert.equal(g.api.snapshot().status,'error');
});

test('accepting retains the displayed emergency and starts automatic flight, not manual input',async()=>{
 const g=game(),target=g.api.snapshot().targetId;await g.api.start();
 assert.equal(g.api.snapshot().targetId,target);assert.equal(g.api.snapshot().phase,'automatic');
 for(let i=0;i<100;i++)g.tick(50);assert.ok(g.api.snapshot().z>2.5);assert.deepEqual(g.errors,[]);
});

test('automatic flight continues with a disconnected controller and waits for a valid handoff',async()=>{
 const g=game();g.api.settings.source='bridge';await g.api.start();for(let i=0;i<4000&&g.api.snapshot().phase==='automatic';i++)g.tick(50);
 assert.equal(g.api.snapshot().phase,'handoff');const before=g.api.snapshot();g.api.requestTakeover();assert.equal(g.api.snapshot().phase,'handoff');g.tick(1000);assert.equal(g.api.snapshot().x,before.x);
 g.api.settings.source='keyboard';g.tick(50);g.api.requestTakeover();assert.equal(g.api.snapshot().phase,'manual');assert.deepEqual(g.errors,[]);
});

test('manual landing succeeds, keeps rendering, returns to a pending task, and can accept again',async()=>{
 const g=game();g.api.manual({landing:true});for(let i=0;i<26;i++)g.tick(50);
 assert.deepEqual(g.errors,[]);assert.equal(g.api.snapshot().status,'success');assert.equal(g.api.snapshot().targetIndex,1);assert.equal(g.nodes.get('result').open,true);assert.equal(g.nodes.get('resultTitle').textContent,'降落交付完成');
 const frames=g.frames;for(let i=0;i<6;i++)g.tick(1000);assert.ok(g.frames>frames);assert.equal(g.api.snapshot().status,'ready');assert.equal(g.api.snapshot().time,300);assert.equal(g.api.snapshot().phase,'pending');assert.equal(g.nodes.get('result').open,false);
 await g.api.start();assert.equal(g.api.snapshot().phase,'automatic');assert.deepEqual(g.errors,[]);
});

test('return-to-standby cancels an automatic mission and leaves a new emergency unaccepted',async()=>{
 const g=game();await g.api.start();g.api.returnToStandby();assert.equal(g.api.snapshot().status,'ready');assert.equal(g.api.snapshot().phase,'pending');assert.equal(g.api.snapshot().time,300);
});

test('production bridge input drives the gimbal and stale data stops camera movement',()=>{
 const g=game();g.api.manual();g.api.settings.source='bridge';g.api.controllerLink.ingest({connected:true,serialOpen:true,ageMs:0,axes:[0,0,0,0],buttons:[],dial:-1},0);g.tick(50);assert.ok(g.api.gimbal.pitch(0)<-38);const pitch=g.api.gimbal.pitch(0);g.tick(650);assert.equal(g.api.gimbal.pitch(0),pitch);assert.deepEqual(g.errors,[]);
});

test('a stalled manual frame consumes real mission time without jumping the aircraft',()=>{
 const g=game();g.api.manual();g.api.settings.source='bridge';g.api.controllerLink.ingest({connected:true,serialOpen:true,ageMs:0,axes:[0,0,1,0],buttons:[]},500);g.tick(500);const {x,time}=g.api.snapshot();assert.ok(x>0&&x<.5);assert.ok(Math.abs(time-299.5)<1e-9);assert.deepEqual(g.errors,[]);
});
