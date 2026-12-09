import {clamp,axisValue,newFlight,stepFlight,deliveryStatus,advanceDrop} from './flight.js';
import {applyQuality,qualityPresets,AdaptiveQuality} from './quality.js';
import {ControllerLink,streamController} from './controller-link.js';
import {deliveryView,dropPressed} from './delivery.js';
import {StartGesture} from './start-gesture.js';
import {DEFAULT_SPAWN,missionPlans,missionPosition,chooseMission} from './missions.js';
import {GimbalCamera} from './gimbal.js';
import {FlightGuide,FLIGHT_LESSONS} from './flight-guide.js';
import {TilePrefetcher,waitForDetail} from './tile-prefetch.js';
import {ViewStreaming,OrbitTransition} from './view-streaming.js';
import {FlightAttitude,modelOrientation} from './attitude.js';
import {inspectRenderer} from './renderer-info.js';
import {installBasemap} from './basemap.js';
const C=window.Cesium, $=id=>document.getElementById(id);
const defaults=()=>({source:'bridge',djiIntegrated:true,quality:'smooth',device:'',deadzone:.08,dropButton:0,pauseButton:1,actionVersion:2,model:'Normal_Drone',modelHeading:0,wind:'off',gimbalSpeed:40,gimbalInvert:'normal',gimbalAxis:4,channels:{yaw:{axis:0,invert:false,center:0},up:{axis:1,invert:true,center:0},right:{axis:2,invert:false,center:0},forward:{axis:3,invert:true,center:0}}});
function stored(key,fallback){try{return JSON.parse(localStorage.getItem(key))??fallback;}catch{return fallback;}}
let settings=Object.assign(defaults(),stored('skyrescue-settings',{}));
if(stored('skyrescue-settings',{}).actionVersion!==2){settings.dropButton=0;settings.pauseButton=1;settings.actionVersion=2;}
if(!qualityPresets[settings.quality])settings.quality='smooth';
if(!stored('skyrescue-settings',{}).djiIntegrated){settings.source='bridge';settings.djiIntegrated=true;try{localStorage.setItem('skyrescue-settings',JSON.stringify(settings));}catch{}}
if(!settings.channels || !['yaw','up','right','forward'].every(k=>settings.channels[k])) settings=defaults();
function save(){try{localStorage.setItem('skyrescue-settings',JSON.stringify(settings));}catch{}}
if(stored('skyrescue-settings',{}).scenarioVersion!==3){settings.spawn={...DEFAULT_SPAWN};settings.scenarioVersion=3;save();}
let viewer,tileset,drone,enu,inverse,home,sites=[],flight=newFlight(),status='loading',targetIndex=0,score=0,paused=false,cameraMode=0,dropHeld=false,keys=new Set(),previousPause=false,bridge={connected:false};
let worldPosition=new C.Cartesian3(),ground=0,lastSurface=0,toastUntil=0,tilesReady=false,lastDeviceList='',lastInput=false,trail=[],trailEntity;
let surfaceProbe,trailDistance=0,lastHud=0,frameRate=0,frameWindowStart,framesInWindow=0;
const controls={yaw:0,up:0,right:0,forward:0};
const markerEntities=[];
const controllerLink=new ControllerLink();
const startGesture=new StartGesture();
const flightGuide=new FlightGuide();
const gimbal=new GimbalCamera();
const attitude=new FlightAttitude();
const adaptiveQuality=new AdaptiveQuality();
const tilePrefetcher=new TilePrefetcher();
const viewStreaming=new ViewStreaming();
const orbitTransition=new OrbitTransition();
let lastCameraState,orientationCache;
let rendererInfo={name:'正在检测图形设备',kind:'integrated',concurrency:2,software:false,discrete:false};
const controllerStream=streamController(controllerLink);
let inputHover=false,pendingTiles=0,processingTiles=0,failedTiles=0,loadedTiles=0;
let overview=true,previousDrop=false,deliveryActive=false;
let missionPool=[],lastMissionId=stored('aed-last-mission',null);
let resultUntil=0;
const world=p=>C.Matrix4.multiplyByPoint(enu,new C.Cartesian3(p.x,p.y,p.z),new C.Cartesian3());
const local=p=>C.Matrix4.multiplyByPoint(inverse,p,new C.Cartesian3());
const modelResources=new Map();
async function modelResource(key){
 if(!modelResources.has(key))modelResources.set(key,(async()=>{
  const optimized=`/assets/Drone/optimized/${key}.glb`;
  try{if((await fetch(optimized,{method:'HEAD'})).ok)return optimized;}catch{}
  return `/assets/Drone/${key}.glb`;
 })());
 return modelResources.get(key);
}
async function refreshDroneModel(){
 const key=settings.model,uri=await modelResource(key);
 if(drone&&settings.model===key)drone.model.uri=uri;
}
const font='14px "Microsoft YaHei", sans-serif';
function toast(text,duration=4){$('toast').textContent=text;$('toast').classList.add('visible');toastUntil=performance.now()+duration*1000;}
function pause(reason='任务已暂停，再次按 P 继续'){if(status==='running'&&!paused){paused=true;keys.clear();dropHeld=false;deliveryActive=false;flight.hold=0;flight.vx=flight.vy=flight.vz=0;toast(reason,8);}}
function togglePause(){if(status!=='running')return;paused=!paused;keys.clear();dropHeld=false;deliveryActive=false;flight.hold=0;if(paused)flight.vx=flight.vy=flight.vz=0;toast(paused?'任务已暂停':'继续救援');}
function fail(message){status='error';$('mapStatus').textContent='载入失败';$('startBtn').textContent='刷新重试';$('startBtn').disabled=false;$('taskHint').textContent=message;toast(message,60);console.error(message);}
async function init(){
 try{
  if(!C)throw Error('Cesium 引擎未加载，请通过启动游戏.cmd 访问。');
  viewStreaming.attach(C.RequestScheduler,location.origin);
  C.Ion.defaultAccessToken='';
  viewer=new C.Viewer('globe',{imageryProvider:false,baseLayer:false,terrainProvider:new C.EllipsoidTerrainProvider(),animation:false,timeline:false,baseLayerPicker:false,geocoder:false,homeButton:false,sceneModePicker:false,navigationHelpButton:false,fullscreenButton:false,selectionIndicator:false,infoBox:false,shouldAnimate:true,scene3DOnly:true,contextOptions:{webgl:{alpha:false,antialias:true,powerPreference:'high-performance'}}});
  rendererInfo=inspectRenderer(viewer.scene.canvas);viewStreaming.configureDevice(rendererInfo);
  $('gpuBadge').textContent=rendererInfo.software?'软件渲染':rendererInfo.discrete?'独显 · 自动加载':/intel/i.test(rendererInfo.name)?'核显 · 自动加载':'标准图形模式';
  $('gpuBadge').dataset.kind=rendererInfo.kind;$('gpuBadge').title=rendererInfo.name;
  $('gpuStatus').textContent=`图形设备：${rendererInfo.name}${rendererInfo.software?'。当前为软件渲染，请使用“打开独显窗口.cmd”重新打开。':`。自动请求并发上限 ${rendererInfo.concurrency}。`}`;
  $('gpuStatus').classList.toggle('software-warning',rendererInfo.software);
  if(rendererInfo.software)toast('当前浏览器使用软件渲染。请使用项目内“打开独显窗口.cmd”，提升实际绘制速度。',12);
  viewer.scene.globe.baseColor=C.Color.fromCssColorString('#253c47');viewer.scene.globe.depthTestAgainstTerrain=true;
  viewer.scene.globe.maximumScreenSpaceError=3;viewer.scene.globe.tileCacheSize=128;
  installBasemap(C,viewer,text=>{$('basemapStatus').textContent=text;});
  viewer.scene.backgroundColor=C.Color.fromCssColorString('#071821');viewer.scene.fog.enabled=false;
  viewer.scene.screenSpaceCameraController.enableInputs=false;
  viewer.scene.globe.enableLighting=false;viewer.shadows=false;
  viewer.scene.renderError.addEventListener((_s,e)=>fail('渲染失败：'+e.message));
  viewer.clock.currentTime=C.JulianDate.fromIso8601('2026-06-01T04:00:00Z');
  const options={maximumScreenSpaceError:1,maximumMemoryUsage:1024,skipLevelOfDetail:false,
    preferLeaves:true,cullRequestsWhileMoving:false,dynamicScreenSpaceError:false,
    foveatedScreenSpaceError:false,foveatedTimeDelay:0,progressiveResolutionHeightFraction:0};
  if(typeof C.Cesium3DTileset.fromUrl==='function')tileset=await C.Cesium3DTileset.fromUrl('/assets/models/tileset.json',options);
  else {tileset=new C.Cesium3DTileset({url:'/assets/models/tileset.json',...options});await tileset.readyPromise;}
  applyQuality(viewer,tileset,settings.quality);
  tileset.loadProgress.addEventListener((pending,processing)=>{pendingTiles=pending;processingTiles=processing;});
  tileset.tileLoad.addEventListener(()=>loadedTiles++);
  tileset.tileFailed.addEventListener(e=>{failedTiles++;console.warn('城市细节资源加载失败',e.message);});
  const center=tileset.boundingSphere.center;
  enu=C.Transforms.eastNorthUpToFixedFrame(center);inverse=C.Matrix4.inverseTransformation(enu,new C.Matrix4());
  home={...spawnPoint(DEFAULT_SPAWN.longitude,DEFAULT_SPAWN.latitude),name:'急救起降站'};
  const point=spawnPoint(settings.spawn?.longitude,settings.spawn?.latitude);
  if(point)Object.assign(home,point);else if(settings.spawn)toast('保存的起点超出训练范围，已恢复默认起点。',8);
  missionPool=missionPlans.map(p=>({...p,...missionPosition(p,C,inverse,C.Cartographic.fromCartesian(center).height)}));
  lookAtLaunch();
  viewer.scene.primitives.add(tileset);
  $('mapStatus').textContent='定位起降点与救援点…';
  const points=[home,...missionPool];
  const cartos=points.map(p=>C.Cartographic.fromCartesian(world(p)));
  let sampled;
  if(viewer.scene.sampleHeightSupported){
    try{
      const sampling=viewer.scene.sampleHeightMostDetailed(cartos);
      sampled=await Promise.race([sampling,new Promise(resolve=>setTimeout(()=>resolve(null),25000))]);
    }catch(e){console.warn('实景高度采样失败',e);}
  }
  let fallbacks=0;
  points.forEach((p,i)=>{
    if(sampled?.[i]&&Number.isFinite(sampled[i].height)){
      const cart=sampled[i],point=local(C.Cartesian3.fromRadians(cart.longitude,cart.latitude,cart.height));Object.assign(p,point);p.z+=1.2;p.surfaceSampled=true;
    }else {p.z=150;fallbacks++;}
    if(i>0&&(p.z<home.z-60||p.z>home.z+220)){p.z=home.z+20;p.surfaceSampled=false;fallbacks++;}
    addPad(p,i===0,i);
  });
  if(fallbacks)toast('部分实景表面暂不可用，已使用高空训练平台。可重启重新采样。',12);
  // Keep all four requested destinations in the draw; unavailable surfaces
  // use the visible fallback training platform rather than silently removing a site.
  selectMission(false);
  flight=newFlight(home);ground=home.z;worldPosition=world(flight);
  drone=viewer.entities.add({name:'AED 救援无人机',position:new C.CallbackProperty(()=>worldPosition,false),orientation:new C.CallbackProperty(()=>orientationCache=modelOrientation(C,worldPosition,flight,attitude,Number(settings.modelHeading),orientationCache),false),model:{uri:await modelResource(settings.model),scale:1,minimumPixelSize:70,maximumScale:80,silhouetteColor:C.Color.fromCssColorString('#72f5c4'),silhouetteSize:1.5},viewFrom:new C.Cartesian3(0,-50,30)});
  trailEntity=viewer.entities.add({polyline:{positions:new C.CallbackProperty(()=>trail,false),width:2,material:C.Color.fromCssColorString('#72f5c4').withAlpha(.65)}});
  $('mapStatus').textContent='补齐起点最高层近景…';updateCamera();
  const detailed=await waitForDetail(viewer,tileset);
  if(!detailed)toast('精细瓦片仍在后台加载，可先起飞或停留等待。',6);
  tilePrefetcher.init();
  status='ready';tilesReady=true;$('startBtn').disabled=false;$('startBtn').textContent='开始训练 →';$('mapStatus').textContent='城市实景 · 本地加载';
  $('sceneInfo').textContent=`CESIUM ${C.VERSION} · ${fallbacks?'训练平台':'实景起降点'}`;
  $('taskHint').textContent='等待开始';
  showSpawn();
  updateCamera();hud();
 }catch(e){fail(e.message);}
}
function addPad(p,isHome,index){
 const color=C.Color.fromCssColorString(isHome?'#72f5c4':'#ffb178');
 const entity=viewer.entities.add({name:p.name,position:world(p),ellipse:{semiMajorAxis:10,semiMinorAxis:10,height:C.Cartographic.fromCartesian(world(p)).height,material:color.withAlpha(.5),outline:true,outlineColor:color},label:{text:isHome?'H · AED 起降站':'✚ 投递点',font,fillColor:color,outlineColor:C.Color.BLACK,outlineWidth:3,style:C.LabelStyle.FILL_AND_OUTLINE,pixelOffset:new C.Cartesian2(0,-30),disableDepthTestDistance:Number.POSITIVE_INFINITY,scale:.9},point:{pixelSize:8,color,outlineColor:C.Color.WHITE,outlineWidth:2,disableDepthTestDistance:Number.POSITIVE_INFINITY}});
 markerEntities.push(entity);
 p.markers=[entity];
 if(!isHome){const beacon=viewer.entities.add({polyline:{positions:[world(p),world({...p,z:p.z+80})],width:2,material:color.withAlpha(.6)}});markerEntities.push(beacon);p.markers.push(beacon);p.markers.forEach(e=>e.show=false);}
}
function selectMission(commit=true){
 const target=chooseMission(missionPool,lastMissionId);sites=[target];
 for(const entity of markerEntities)entity.show=false;
 for(const entity of [...home.markers,...target.markers])entity.show=true;
 if(commit){lastMissionId=target.id;try{localStorage.setItem('aed-last-mission',target.id);}catch{}}
 $('targetName').textContent=target.name;
 const li=document.createElement('li');li.className='active';li.append(target.name+' ');
 const state=document.createElement('span');state.textContent=commit?'派送中':'待派送';li.append(state);$('stops').replaceChildren(li);
}
function start(){
 if(status==='error'){location.reload();return;}
 if(!tilesReady)return;
 startGesture.reset();flightGuide.reset();attitude.reset();orbitTransition.reset();trailDistance=0;
 resultUntil=0;
 selectMission();
 surfaceProbe=undefined;
 $('result').close();targetIndex=0;score=0;flight=newFlight(home);worldPosition=world(flight);ground=home.z;trail=[];paused=false;dropHeld=false;deliveryActive=false;keys.clear();status='running';overview=false;
 $('startBtn').textContent='任务进行中';$('startBtn').disabled=true;
 toast(settings.source==='keyboard'?'训练开始：W/S 升降，方向键移动，E 投递。':'训练开始：左杆升降与偏航，右杆移动；拍照键投递，Fn 暂停。',6);updateMission();updateCamera();
}
function finish(success,message){
 status=success?'success':'failed';deliveryActive=false;paused=false;keys.clear();dropHeld=false;flight.vx=flight.vy=flight.vz=0;
 const finalScore=success?score+Math.round(flight.time*5+flight.battery*3):score;
 const best=stored('skyrescue-best',0);if(success&&finalScore>best){try{localStorage.setItem('skyrescue-best',JSON.stringify(finalScore));}catch{}}
 $('best').textContent=`${Math.max(best,success?finalScore:0)} 分`;
 $('resultTitle').textContent=success?'投递训练完成':'任务结束';$('resultText').textContent=message+` 已完成 ${Math.min(targetIndex,1)}/1 次派送，航程 ${Math.round(flight.travel)} m。`;
 $('resultScore').textContent=`${finalScore} 分`;resultUntil=performance.now()+5000;$('resultCountdown').textContent='5 秒后返回待机';
 if(!$('result').open)$('result').showModal();$('startBtn').textContent='再次挑战 →';$('startBtn').disabled=false;hud();
}
function returnToStandby(){
 if(!tilesReady)return;
 resultUntil=0;$('result').close();startGesture.reset();flightGuide.reset();attitude.reset();orbitTransition.reset();surfaceProbe=undefined;trailDistance=0;keys.clear();
 deliveryActive=false;dropHeld=false;previousDrop=false;paused=false;targetIndex=0;score=0;
 flight=newFlight(home);ground=home.z;worldPosition=world(flight);trail=[];
 status='ready';overview=true;selectMission(false);
 $('stage').textContent='待命';$('startBtn').textContent='开始训练 →';$('startBtn').disabled=false;
 $('taskHint').textContent='已回到起降站，等待开始。';
 updateCamera();hud();
}
function updateMission(){
 const target=sites[0];$('targetName').textContent=target.name;$('stage').textContent='1 / 1';
 document.querySelectorAll('#stops li').forEach((li,i)=>{li.className=i<targetIndex?'done':i===targetIndex?'active':'';li.querySelector('span').textContent=i<targetIndex?'已送达':i===targetIndex?'派送中':'待派送';});
 $('taskHint').textContent='按钮亮绿后，按拍照键投递。';
}
function readInput(){
 const settingsOpen=$('settings').open;
 let pads=[];
 if(settings.source==='gamepad'){
  try{pads=Array.from(navigator.getGamepads?.()||[]).filter(Boolean);}catch{}
 }
 const descriptor=pads.map(p=>`${p.index}:${p.id}`).join('|');
 if(descriptor!==lastDeviceList){lastDeviceList=descriptor;const select=$('device');select.replaceChildren();if(!pads.length)select.add(new Option('未检测到游戏控制器',''));pads.forEach(p=>select.add(new Option(`${p.index} · ${p.id}`,String(p.index))));if(pads.some(p=>String(p.index)===settings.device))select.value=settings.device;else if(pads[0]){settings.device=String(pads[0].index);select.value=settings.device;}}
 const pad=pads.find(p=>String(p.index)===settings.device);
 $('device').closest('label').hidden=settings.source!=='gamepad';
 if(settings.source==='bridge')bridge=controllerLink.snapshot(performance.now());
 const hardware=settings.source==='bridge'?bridge:pad;
 const connected=settings.source==='keyboard'||Boolean(hardware&&(settings.source!=='bridge'||hardware.connected));
 const linked=settings.source==='bridge'?bridge.linked:connected;
 const wasConnected=lastInput;
 inputHover=settings.source!=='keyboard'&&!connected;
 if(inputHover){flight.vx=flight.vy=flight.vz=0;flight.hold=0;dropHeld=false;deliveryActive=false;}
 // Announce physical port changes only when fresh backend evidence is available.
 // A delayed UI frame or lost SSE connection must not invent a USB unplug/replug.
 const portKnown=settings.source!=='bridge'||bridge.portKnown;
 const portConnected=settings.source==='bridge'?bridge.portOpen:connected;
 if(portKnown){
  if(!portConnected&&wasConnected&&settings.source!=='keyboard')toast('遥控器串口已关闭，无人机悬停；恢复后自动继续。',5);
  if(portConnected&&!lastInput&&settings.source!=='keyboard')toast(status==='running'?'遥控器串口已恢复，可继续操控。':'输入已连接。建议先回中校准，核对各摇杆方向。',5);
  lastInput=portConnected;
 }
 const inputLabel=settings.source==='keyboard'?'键盘 · MODE 2':connected?(settings.source==='bridge'?`DJI ${bridge.port||'UDP'} · 在线`:'游戏控制器在线'):linked?'输入暂时延迟 · 悬停':'输入离线 · 悬停等待重连';
 if($('inputStatus').textContent!==inputLabel)$('inputStatus').textContent=inputLabel;
 if(settingsOpen){
 $('deviceStatus').textContent=settings.source==='bridge'?`${bridge.port||'DJI'} · ${bridge.transport} 独立输入通道 · ${bridge.rate||0} 包/秒 · 最近数据 ${bridge.ageMs??'—'} ms · 通道异常 ${bridge.transportErrors} 次 · 累计 ${bridge.packets||0} 包 · 校验异常 ${bridge.invalid||0} · ${connected?'原始通道 ['+(bridge.raw||[]).join(', ')+']':bridge.message||'等待有效摇杆数据'}`:hardware&&connected?`${hardware.id} · ${hardware.axes?.length||0} 通道 · ${hardware.buttons?.length||0} 按钮`:'未检测到 USB 游戏控制器，连接后请按键或拨动摇杆。';
 $('physicalButtonStatus').hidden=settings.source!=='bridge';
 $('physicalButtonStatus').textContent=bridge.buttonPackets?`实体按键已接入 · ${bridge.buttonPackets} 包 · 拍照键：${bridge.buttons?.[0]?'按下':'松开'} · Fn：${bridge.buttons?.[1]?'按下':'松开'}`:'正在等待实体按键数据；可使用屏幕投递按钮。';
 $('controllerHint').textContent=settings.source==='bridge'?'拍照键投递 · Fn 暂停 · 拨轮调整相机俯仰。':settings.source==='gamepad'?'按通道映射控制飞行；拨轮通道可在设置中修改。':'W/S 升降 · 方向键移动 · PageUp/Down 调整相机。';
 }
 const axes=hardware?.axes||[];
 const modal=settingsOpen||$('result').open;
 for(const key of Object.keys(controls)){
   const ch=settings.channels[key];
   if(settingsOpen){const meter=$(`meter-${key}`);if(meter)meter.value=axes[ch.axis]??0;}
   controls[key]=settings.source==='keyboard'?0:connected?axisValue(axes[ch.axis],ch.center,settings.deadzone,ch.invert):0;
 }
 const pressed=code=>keys.has(code)?1:0;
 if(settings.source==='keyboard')Object.assign(controls,{yaw:pressed('KeyD')-pressed('KeyA'),up:pressed('KeyW')-pressed('KeyS'),right:pressed('ArrowRight')-pressed('ArrowLeft'),forward:pressed('ArrowUp')-pressed('ArrowDown')});
 const button=n=>{const b=hardware?.buttons?.[n];return Boolean(typeof b==='object'?b.pressed:b);};
 const pauseButton=connected&&settings.source!=='keyboard'&&button(settings.pauseButton);
 if(pauseButton&&!previousPause&&!modal&&wasConnected)togglePause();previousPause=pauseButton;
 const intent=dropPressed({source:settings.source,keyboard:keys.has('KeyE'),remote:connected&&button(settings.dropButton),previous:previousDrop});
 previousDrop=intent.held;
 const drop=intent.trigger&&!modal;
 const canStart=tilesReady&&status==='ready'&&!settingsOpen&&!document.hidden;
 const gestureStart=startGesture.update(controls,{enabled:canStart&&settings.source!=='keyboard',connected,now:performance.now()});
 if(canStart){
  const label=startGesture.armed?'手势已确认 · 松杆回中开始':'开始训练 →';
  if($('startBtn').textContent!==label)$('startBtn').textContent=label;
 }
 if(gestureStart)start();
 if(paused||modal||keys.has('Space'))for(const k of Object.keys(controls))controls[k]=0;
 $('leftStick').style.transform=`translate(${controls.yaw*16}px,${-controls.up*16}px)`;$('rightStick').style.transform=`translate(${controls.right*16}px,${-controls.forward*16}px)`;
 const dial=settings.source==='keyboard'?pressed('PageUp')-pressed('PageDown'):connected?(settings.source==='bridge'?hardware.dial:axes[settings.gimbalAxis])||0:0;
 return {drop:drop&&!paused&&!inputHover,hover:inputHover,fine:keys.has('ShiftLeft')||keys.has('ShiftRight'),dial,gimbalEnabled:connected&&!modal&&!paused&&!overview};
}
function lookAtLaunch(){
 const position=world({...home,z:home.z+2.5});
 viewer.camera.lookAt(position,new C.HeadingPitchRange(0,C.Math.toRadians(gimbal.pitch(0)),95));
}
function updateCamera(){
 if(!viewer||!drone||!enu)return;
 const state=[flight.x,flight.y,flight.z,flight.yaw,gimbal.pitch(cameraMode),cameraMode,overview,status];
 if(lastCameraState&&state.every((value,i)=>value===lastCameraState[i])&&!orbitTransition.active)return;
 lastCameraState=state;viewer.scene.requestRender?.();
 if(status==='ready'&&overview){
   orbitTransition.sample({heading:0,pitch:C.Math.toRadians(gimbal.pitch(0)),range:95,zOffset:0},0,performance.now());
   lookAtLaunch();
   drone.show=true;return;
 }
 const pos=world(flight);
 const pitch=C.Math.toRadians(gimbal.pitch(cameraMode));
 const orbit=orbitTransition.sample({heading:cameraMode===1?0:flight.yaw,pitch,range:cameraMode===1?580:95,zOffset:cameraMode===1?-20:0},cameraMode,performance.now());
 if(cameraMode<2)viewer.camera.lookAt(world({...flight,z:flight.z+orbit.zOffset}),new C.HeadingPitchRange(orbit.heading,orbit.pitch,orbit.range));
 if(cameraMode===2){viewer.camera.lookAtTransform(C.Matrix4.IDENTITY);viewer.camera.setView({destination:world({...flight,z:flight.z+1}),orientation:{heading:flight.yaw,pitch,roll:0}});}
 drone.show=cameraMode!==2;
}
function surfaceAt(p){
 if(!viewer.scene.sampleHeightSupported)return;
 try{const ca=C.Cartographic.fromCartesian(world(p));const h=viewer.scene.sampleHeight(ca,[drone,trailEntity,...markerEntities],1);if(Number.isFinite(h))return local(C.Cartesian3.fromRadians(ca.longitude,ca.latitude,h)).z;}catch{}
}
function requestDelivery(){
 if(deliveryActive)return;
 const view=deliveryView(flight,sites[targetIndex],{running:status==='running',paused,offline:inputHover});
 if(view.disabled){toast(view.hint,3);return;}
 deliveryActive=true;flight.hold=0;flight.vx=flight.vy=flight.vz=0;toast('开始投递，无人机自动悬停。',3);
}
function simulate(dt,input){
 if(status!=='running'||paused)return;
 if(keys.has('Space')){flight.vx*=Math.exp(-12*dt);flight.vy*=Math.exp(-12*dt);flight.vz*=Math.exp(-12*dt);}
 stepFlight(flight,controls,dt,{fine:input.fine,wind:settings.wind==='on',hover:input.hover,positionHold:deliveryActive});
 const now=performance.now();
 // Depth picking reads pixels from the GPU. Reuse the sample while hovering
 // over the same surface, and refresh when its visible tiles change.
 if(now-lastSurface>(flight.z-ground>35?500:250) && (!surfaceProbe || surfaceProbe.loadedTiles!==loadedTiles ||
    Math.hypot(flight.x-surfaceProbe.x,flight.y-surfaceProbe.y)>=1.5)){
  lastSurface=now;
  const height=surfaceAt(flight);
  ground=Number.isFinite(height)?height:-100;
  surfaceProbe={x:flight.x,y:flight.y,loadedTiles};
 }
 if(flight.z<ground+1){finish(false,'无人机触碰实景表面，请保持足够高度。');return;}
 if(flight.z<home.z-70||flight.z>home.z+240){finish(false,'超出训练高度范围，请在起点相对高度 -70 至 240 m 内飞行。');return;}
 if(Math.hypot(flight.x,flight.y)>900){finish(false,'已飞出任务边界（距场景中心 900 m）。');return;}
 if(flight.time<=0||flight.battery<=0){finish(false,flight.time<=0?'派送时间耗尽。':'电池电量耗尽。');return;}
 if(advanceDrop(flight,sites[targetIndex],deliveryActive,dt)){
   deliveryActive=false;
   score+=1000;targetIndex++;flight.hold=0;
   const stop=document.querySelector('#stops li');if(stop){stop.className='done';stop.querySelector('span').textContent='已送达';}
   finish(true,`${sites[0].name}已收到 AED，任务成功。`);return;
 }
 worldPosition=world(flight);
}
function drawRadar(){
 const canvas=$('radar'),ctx=canvas.getContext('2d');ctx.clearRect(0,0,260,220);
 ctx.save();ctx.translate(130,110);ctx.strokeStyle='#8eb8c31d';ctx.lineWidth=1;
 for(const r of [35,70,105]){ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.stroke();}
 ctx.beginPath();ctx.moveTo(-125,0);ctx.lineTo(125,0);ctx.moveTo(0,-105);ctx.lineTo(0,105);ctx.stroke();
 ctx.fillStyle='#7d9aa8';ctx.font='10px Segoe UI';ctx.fillText('N',-3,-94);
 const scale=.16,px=p=>[(p.x-flight.x)*scale,-(p.y-flight.y)*scale];
 if(home){const [x,y]=px(home);ctx.strokeStyle='#72f5c4';ctx.strokeRect(clamp(x,-120,120)-4,clamp(y,-98,98)-4,8,8);}
 sites.forEach((p,i)=>{let [x,y]=px(p);x=clamp(x,-120,120);y=clamp(y,-98,98);ctx.fillStyle=i<targetIndex?'#72f5c4':'#ffb178';ctx.globalAlpha=i===targetIndex?1:.4;ctx.beginPath();ctx.arc(x,y,i===targetIndex?5:3,0,Math.PI*2);ctx.fill();ctx.fillText(String(i+1),x+9,y+4);});ctx.globalAlpha=1;
 if(sites[targetIndex]){const [x,y]=px(sites[targetIndex]);ctx.setLineDash([3,5]);ctx.strokeStyle='#ffb17866';ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(clamp(x,-120,120),clamp(y,-98,98));ctx.stroke();ctx.setLineDash([]);}
 ctx.rotate(flight.yaw);ctx.fillStyle='#72f5c4';ctx.beginPath();ctx.moveTo(0,-9);ctx.lineTo(6,6);ctx.lineTo(0,3);ctx.lineTo(-6,6);ctx.closePath();ctx.fill();ctx.restore();
}
function updateGuide(){
 const phase=flightGuide.phase({status,height:flight.z-(home?.z||0),armed:startGesture.armed,blocked:paused||deliveryActive||$('settings').open||$('result').open});
 const guide=$('flightGuide'),lesson=flightGuide.lesson;
 guide.hidden=phase==='hidden';guide.dataset.phase=phase;guide.dataset.input=settings.source;guide.dataset.lesson=String(Boolean(lesson&&phase===lesson.id));
 document.body.dataset.guide=phase;
 const text={loading:['准备训练','救援场景载入中','正在定位起飞点，稍后跟随动画启动。'],start:['01 · 启动飞机','双杆内八，保持 1 秒','左摇杆推向右下 ↘，右摇杆推向左下 ↙，然后松杆回中。'],release:['01 · 手势已确认','松开双杆，回到中心','两根摇杆回中后启动飞机。'],takeoff:['02 · 缓缓起飞','左摇杆向上推','向上推左杆起飞，松杆悬停。接下来练习转向与移动。']};
 if(text[phase]){
  const [step,title,description]=text[phase];$('guideStep').textContent=step;$('guideTitle').textContent=title;
  $('guideDescription').textContent=settings.source==='keyboard'?(phase==='takeoff'?'按住 W 上升，松开悬停。随后跟随提示练习飞行。':phase==='loading'?description:'点击「开始训练」或按 Enter 启动。遥控器手势如下图。'):description;
 }else if(lesson&&phase===lesson.id){
  $('guideStep').textContent=`飞行教程 · ${flightGuide.index+1} / ${FLIGHT_LESSONS.length}`;
  $('guideTitle').textContent=`${lesson.arrow} ${lesson.title}`;
  const action=settings.source==='keyboard'?`按住 ${lesson.keyboard} 键`:`${lesson.caption} ${lesson.arrow}`;
  $('guideDescription').textContent=flightGuide.waitingRelease?`${lesson.axis==='dial'?'先松开拨轮 / 按键':'先松杆 / 松键回中'}，再${action}。`:`${action}，保持片刻。完成后自动切换下一项。`;
  if(lesson.axis==='dial'&&!flightGuide.waitingRelease){
   const pitch=gimbal.pitch(cameraMode);
   $('guideDescription').textContent=(lesson.sign>0&&pitch> -1)||(lesson.sign<0&&pitch< -89)?'镜头已到角度边界，请先反向调整少许，再按提示操作。':`${action}，实际调整约 6° 即可完成；松开后保持角度。`;
  }
 }
 $('guideLeftCaption').textContent=guide.dataset.lesson==='true'?(lesson.stick==='left'?`${lesson.caption} ${lesson.arrow}`:'左摇杆 · 保持回中'):phase==='takeoff'?'左摇杆 ↑ 上推':'左摇杆 ↘ 右下';
 $('guideRightCaption').textContent=guide.dataset.lesson==='true'?(lesson.stick==='right'?`${lesson.caption} ${lesson.arrow}`:'右摇杆 · 保持回中'):phase==='takeoff'?'右摇杆 · 保持回中':'右摇杆 ↙ 左下';
 $('guideActions').hidden=guide.dataset.lesson!=='true';
 const cameraLesson=guide.dataset.lesson==='true'&&lesson.axis==='dial';
 $('guideController').hidden=cameraLesson;$('gimbalGuide').hidden=!cameraLesson;
 $('gimbalLessonCaption').textContent=phase==='camera-up'?'左后拨轮 · 镜头抬头':'左后拨轮 · 镜头俯视';
 $('gimbalLessonAngle').textContent=`当前俯仰 ${Math.round(gimbal.pitch(cameraMode))}°`;
}
function hud(){
 const target=sites[0],d=target?deliveryStatus(flight,target):null;
 $('timer').textContent=`${String(Math.floor(flight.time/60)).padStart(2,'0')}:${String(Math.floor(flight.time%60)).padStart(2,'0')}`;$('timer').style.color=flight.time<60?'#ffb178':'';
 $('speed').innerHTML=`${Math.hypot(flight.vx,flight.vy).toFixed(1)} <em>m/s</em>`;$('alt').innerHTML=`${(flight.z-(home?.z||0)).toFixed(1)} <em>m</em>`;
 $('vspeed').innerHTML=`${flight.vz.toFixed(1)} <em>m/s</em>`;$('battery').innerHTML=`${Math.round(flight.battery)} <em>%</em>`;
 $('heading').textContent=String(Math.round(((flight.yaw*180/Math.PI)%360+360)%360)).padStart(3,'0')+'°';
 $('gimbalAngle').textContent=`相机俯仰 ${Math.round(gimbal.pitch(cameraMode))}°`;
 $('distance').textContent=d?`${Math.round(d.distance)} m`:'— m';$('pauseBtn').textContent=paused?'继续 P':'暂停 P';
 const dv=deliveryView(flight,target,{running:status==='running',paused,offline:inputHover,active:deliveryActive});
 $('deliveryGuide').dataset.state=status==='running'?dv.state:'idle';
 $('guideTarget').textContent='投递距离 / 高度';
 $('guideDistance').textContent=d?(d.distance<100?d.distance.toFixed(1):Math.round(d.distance)):'—';
 $('guideHeight').textContent=d?d.height.toFixed(1):'—';
 $('guideDistanceMetric').dataset.met=String(status==='running'&&Boolean(d&&d.distance<=7));
 $('guideHeightMetric').dataset.met=String(status==='running'&&Boolean(d&&d.height>=2&&d.height<=10));
 $('guideHeightHint').textContent=!d?'目标 2–10 米':d.height<2?'偏低 ↑ 目标 2–10 米':d.height>10?'偏高 ↓ 目标 2–10 米':'高度合适 · 2–10 米';
 $('guideStatus').textContent=status!=='running'?'待命 · 开始后引导':dv.state==='ready'?'可以投递 · 按投递键':dv.state==='outside'?'继续靠近目标':dv.label;
 $('dropProgress').style.width=`${clamp(flight.hold/2.5*100,0,100)}%`;
 $('dropBtn').className=dv.state;$('dropBtn').dataset.state=dv.state;$('dropBtn').disabled=dv.disabled;
 $('dropBtn').textContent=dv.state==='ready'?`投递 AED · ${settings.source==='keyboard'?'E 键':settings.source==='bridge'?'拍照键':'投递键'}`:dv.label;
 $('dropHint').textContent=dv.state==='ready'&&settings.source==='keyboard'?'已到投递位置 · 按 E 或点击此按钮':dv.hint;
 $('payloadStatus').textContent=status==='success'?'AED 已送达':status==='running'?'已装载 · 本局 1 台 AED':'已装载 · 等待起飞';
 $('flightLabel').textContent=paused?'训练已暂停':status==='running'?(inputHover?'输入延迟 · 悬停':deliveryActive?'正在投递':d?.ready?'可以投递':'飞往投递点'):'无人机待命';
 if(tilesReady){
  const q=qualityPresets[settings.quality],done=tileset.tilesLoaded;
  $('mapStatus').textContent=`校园实景 · ${q.label} · ${viewStreaming.phase==='steady'&&done?'细节就绪':viewStreaming.label}`;
  $('qualityStatus').textContent=`${q.label} · ${frameRate||'—'} FPS · 模型误差 ${q.error} CSS px · 渲染 ${Math.round(viewer.resolutionScale*100)}% · 缓存目标 ${q.memory} MB · 当前使用 ${Math.round(tileset.totalMemoryUsageInBytes/1048576)} MB · 待下载 ${pendingTiles} / 处理中 ${processingTiles} · ${viewStreaming.label} · 请求并发上限 ${viewStreaming.limit} · 累计载入 ${loadedTiles} 块 · 最高层预取 ${tilePrefetcher.completed} 块${failedTiles?' · 失败 '+failedTiles+' 块':''}。`;
 }
 updateGuide();
 if(performance.now()>toastUntil)$('toast').classList.remove('visible');drawRadar();
}
let previous=performance.now();
function frame(now){
 requestAnimationFrame(frame);
 try{
 const elapsed=Math.max(0,(now-previous)/1000);previous=now;
 frameWindowStart??=now;
 framesInWindow++;
 if(now-frameWindowStart>=1000){
  frameRate=Math.round(framesInWindow*1000/(now-frameWindowStart));
  frameWindowStart=now;
  framesInWindow=0;
 }
 if(resultUntil&&now>=resultUntil)returnToStandby();
 else if(resultUntil)$('resultCountdown').textContent=`${Math.ceil((resultUntil-now)/1000)} 秒后返回待机`;
 const input=readInput();if(input.drop)requestDelivery();
 gimbal.update(input.dial,elapsed,cameraMode,{enabled:input.gimbalEnabled,invert:settings.source!=='keyboard'&&settings.gimbalInvert==='reverse',speed:Number(settings.gimbalSpeed)});
 // A long render stall must not apply fresh stick input to a past interval.
 let remaining=Math.min(elapsed,.1);
 if(status==='running'&&!paused)flight.time=Math.max(0,flight.time-(elapsed-remaining));
 while(remaining>0){const dt=Math.min(remaining,.05);simulate(dt,input);remaining-=dt;}
 if(status==='running'&&(!trail.length||flight.travel-trailDistance>=2)){
  trail.push(worldPosition);
  trailDistance=flight.travel;
  if(trail.length>1600)trail.shift();
 }
  const oldPitch=attitude.pitch,oldRoll=attitude.roll;
  attitude.update(flight,Math.min(elapsed,.1),{hold:paused||inputHover||status!=='running'});
  if(viewer&&(Math.abs(attitude.pitch-oldPitch)+Math.abs(attitude.roll-oldRoll)>1e-5))viewer.scene.requestRender?.();
  flightGuide.update({status,height:flight.z-(home?.z||0),controls,dial:input.dial,cameraPitch:gimbal.pitch(cameraMode),cameraMode,dt:Math.min(elapsed,.1),blocked:paused||inputHover||deliveryActive||$('settings').open||$('result').open});
  if(tilesReady){
   viewStreaming.update({now,pitch:gimbal.pitch(cameraMode),heading:flight.yaw,mode:cameraMode,speed:Math.hypot(flight.vx,flight.vy,flight.vz),transitioning:orbitTransition.active,pending:pendingTiles,processing:processingTiles,ready:tileset.tilesLoaded,frameMs:elapsed*1000,tileset,key:settings.quality});
   if(viewStreaming.limit>0&&viewStreaming.phase!=='steady')viewer.scene.requestRender?.();
   updateCamera();
   if(worldPosition){
    const lead=world({...flight,x:flight.x+flight.vx*4,y:flight.y+flight.vy*4});
    tilePrefetcher.update({now,position:[worldPosition.x,worldPosition.y,worldPosition.z],lead:[lead.x,lead.y,lead.z],pending:pendingTiles+processingTiles,suspended:!viewStreaming.allowPrefetch});
   }
   if(viewer.resolutionScale)adaptiveQuality.update({viewer,tileset,key:settings.quality,now,frameMs:frameRate?1000/frameRate:16.7,moving:viewStreaming.cameraMoving||orbitTransition.active||status==='running'&&!paused&&!inputHover&&(Math.hypot(flight.vx,flight.vy,flight.vz)>.1||Math.abs(controls.yaw)>.1)});
  }

 if(now-lastHud>=100){lastHud=now;hud();}
 }catch(error){console.error('训练更新失败',error);fail('训练更新失败：'+error.message+'。点击开始按钮重新载入。');}
}
function buildSettings(){
 showSpawn();
 $('quality').value=settings.quality;$('qualityQuick').value=settings.quality;
 $('calibrationStatus').textContent='松开摇杆后点击回中校准，再逐轴核对方向。';
 for(const key of ['source','deadzone','dropButton','pauseButton','model','wind','modelHeading','gimbalSpeed','gimbalInvert','gimbalAxis'])$(key).value=settings[key];
 const labels={yaw:'左杆横向 · 偏航',up:'左杆纵向 · 升降',right:'右杆横向 · 平移',forward:'右杆纵向 · 前后'};
 $('axisRows').replaceChildren();
 for(const [key,label]of Object.entries(labels)){
  const row=document.createElement('div');row.className='axis-row';
  const name=document.createElement('span');name.textContent=label;row.append(name);
  const meter=document.createElement('meter');meter.id=`meter-${key}`;meter.min=-1;meter.max=1;meter.value=0;row.append(meter);
  const axis=document.createElement('input');axis.type='number';axis.min='0';axis.max='15';axis.value=settings.channels[key].axis;axis.setAttribute('aria-label',label+'通道');axis.addEventListener('change',()=>{settings.channels[key].axis=clamp(Math.round(Number(axis.value)),0,15);settings.channels[key].center=0;save();});row.append(axis);
  const invertLabel=document.createElement('label'),invert=document.createElement('input');invert.type='checkbox';invert.checked=settings.channels[key].invert;invert.addEventListener('change',()=>{settings.channels[key].invert=invert.checked;save();});invertLabel.append(invert,'反向');row.append(invertLabel);$('axisRows').append(row);
 }
}
for(const key of ['source','deadzone','dropButton','pauseButton','model','wind','modelHeading','gimbalSpeed','gimbalInvert','gimbalAxis'])$(key).addEventListener('change',()=>{
 if((key==='dropButton'&&Number($(key).value)===settings.pauseButton)||(key==='pauseButton'&&Number($(key).value)===settings.dropButton)){$(key).value=settings[key];$('calibrationStatus').textContent='投递与暂停不能绑定同一个按键。';return;}
 const ranges={deadzone:[.01,.4],dropButton:[0,31],pauseButton:[0,31],modelHeading:[-180,180],gimbalSpeed:[5,90],gimbalAxis:[0,15]};
 settings[key]=ranges[key]?clamp(Number($(key).value)||0,...ranges[key]):$(key).value;$(key).value=settings[key];
 if(key==='model'&&drone)refreshDroneModel();
 if(key==='source'){keys.clear();previousDrop=false;lastInput=false;bridge={connected:false};}
 save();
});
$('device').onchange=()=>{settings.device=$('device').value;save();};
function spawnPoint(longitude,latitude){
 if(!enu||!Number.isFinite(longitude)||!Number.isFinite(latitude)||Math.abs(longitude)>180||Math.abs(latitude)>90)return null;
 const height=C.Cartographic.fromCartesian(tileset.boundingSphere.center).height;
 const p=local(C.Cartesian3.fromDegrees(longitude,latitude,height));
 return Math.hypot(p.x,p.y)<=850?p:null;
}
function showSpawn(){
 if(!home||!enu)return;
 const c=C.Cartographic.fromCartesian(world(home));
 $('spawnLongitude').value=C.Math.toDegrees(c.longitude).toFixed(8);
 $('spawnLatitude').value=C.Math.toDegrees(c.latitude).toFixed(8);
 $('spawnStatus').textContent=`当前起点：${C.Math.toDegrees(c.longitude).toFixed(8)}° E，${C.Math.toDegrees(c.latitude).toFixed(8)}° N。高度自动贴合模型表面。`;
 $('missionPlanList').replaceChildren();
 for(const p of missionPool){
  const line=document.createElement('p');line.className='small muted';
  line.textContent=`${p.name} · 距起点 ${Math.round(Math.hypot(p.x-home.x,p.y-home.y))} m · ${p.longitude.toFixed(6)}, ${p.latitude.toFixed(6)} · ${p.surfaceSampled?'实景表面':'备用平台'}`;
  $('missionPlanList').append(line);
 }
}
$('applySpawn').onclick=()=>{
 const longitude=Number($('spawnLongitude').value),latitude=Number($('spawnLatitude').value);
 if(!$('spawnLongitude').value.trim()||!$('spawnLatitude').value.trim()||!spawnPoint(longitude,latitude)){$('spawnStatus').textContent='请输入有效 WGS84 经纬度，且位于模型中心 850 米以内。';return;}
 settings.spawn={longitude,latitude};save();location.reload();
};
$('resetSpawn').onclick=()=>{settings.spawn={...DEFAULT_SPAWN};save();location.reload();};
for(const id of ['quality','qualityQuick'])$(id).onchange=()=>{
 settings.quality=$(id).value;save();$('quality').value=settings.quality;$('qualityQuick').value=settings.quality;
 if(tileset)applyQuality(viewer,tileset,settings.quality);
 toast(`已切换${qualityPresets[settings.quality].label}画质，城市细节正在更新。`,4);
};
$('settingsBtn').onclick=()=>{pause('打开设置，任务已暂停。关闭后按 P 继续。');buildSettings();$('settings').showModal();};
for(const id of ['closeSettings','saveSettings'])$(id).onclick=()=>{$('settings').close();save();};
$('calibrate').onclick=()=>{let hw;if(settings.source==='bridge'&&bridge.connected)hw=bridge;else if(settings.source==='gamepad'){try{hw=navigator.getGamepads()[Number(settings.device)];}catch{}}if(!hw){$('calibrationStatus').textContent='校准失败：未连接有效输入设备。';return;}if(Object.values(settings.channels).some(ch=>Math.abs(hw.axes[ch.axis]||0)>.2)){$('calibrationStatus').textContent='请先松开摇杆回中，再点击校准。';return;}for(const ch of Object.values(settings.channels))ch.center=hw.axes[ch.axis]||0;save();$('calibrationStatus').textContent='✓ 回中校准已保存。请核对各摇杆方向。';};
$('resetMapping').onclick=()=>{settings.channels=defaults().channels;settings.deadzone=.08;buildSettings();save();};
$('startBtn').onclick=start;$('restartBtn').onclick=start;$('againBtn').onclick=start;$('resultClose').onclick=returnToStandby;$('pauseBtn').onclick=togglePause;
$('result').addEventListener('cancel',e=>{e.preventDefault();returnToStandby();});
$('resetGimbal').onclick=()=>{viewStreaming.notify(performance.now());gimbal.reset();updateCamera();hud();};
function cycleCamera(){viewStreaming.notify(performance.now());overview=false;cameraMode=(cameraMode+1)%3;toast(['第三人称跟随','战术俯视','机头视角'][cameraMode]);updateCamera();}
$('cameraBtn').onclick=cycleCamera;
$('dropBtn').onclick=requestDelivery;
$('tutorialBtn').onclick=()=>{flightGuide.replay();hud();};
$('skipGuideBtn').onclick=()=>{flightGuide.skip();hud();};
window.addEventListener('keydown',e=>{
 if(e.target.matches('input,select,textarea')||$('settings').open||$('result').open)return;
 if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space','PageUp','PageDown'].includes(e.code))e.preventDefault();
 keys.add(e.code);if(e.repeat)return;if(e.code==='KeyP')togglePause();if(e.code==='KeyV')cycleCamera();if(e.code==='KeyR')start();if(e.code==='Enter'&&status==='ready')start();
});
window.addEventListener('keyup',e=>keys.delete(e.code));window.addEventListener('blur',()=>{keys.clear();dropHeld=false;pause('窗口失去焦点，任务自动暂停。返回后按 P 继续。');});
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause('页面已隐藏，任务自动暂停。');});
$('best').textContent=stored('skyrescue-best',0)?`${stored('skyrescue-best',0)} 分`:'—';
buildSettings();init();requestAnimationFrame(frame);
