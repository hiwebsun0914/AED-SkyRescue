// Public Cesium request-scheduler settings constrain new downloads; the
// processing count supplies backpressure for Draco/texture/GPU preparation.
export class ViewStreaming{
 constructor(){
  this.phase='refining';this.last=null;this.lastChange=-Infinity;this.quietSince=null;
  this.blocked=false;this.profile='';this.limit=2;this.cameraMoving=false;this.finalDetail=true;
  this.device={kind:'integrated',concurrency:2,discrete:false,software:false};this.frameAverage=16.7;this.cooldownUntil=0;
 }
 attach(scheduler,origin){
  this.scheduler=scheduler;
  const url=new URL(origin);this.serverKey=`${url.hostname}:${url.port||(url.protocol==='https:'?'443':'80')}`;
  this.scheduler.throttleRequests=true;this.setLimit(this.device.concurrency);
 }
 configureDevice(info){this.device={...info,discrete:info.kind==='discrete',software:info.kind==='software'};this.frameAverage=16.7;this.cooldownUntil=0;this.setLimit(info.concurrency);}
 setLimit(limit){this.limit=limit;if(this.scheduler)this.scheduler.requestsByServer[this.serverKey]=limit;}
 notify(now){this.lastChange=now;this.quietSince=null;this.profile='';this.phase='moving';this.finalDetail=false;this.setLimit(0);}
 update({now,pitch,heading,mode,speed=0,transitioning=false,pending=0,processing=0,ready=true,frameMs=16.7,tileset,key='smooth'}){
  const previous=this.last;
  const turn=previous?Math.abs(Math.atan2(Math.sin(heading-previous.heading),Math.cos(heading-previous.heading))):0;
  this.cameraMoving=Boolean(previous&&(mode!==previous.mode||Math.abs(pitch-previous.pitch)>.025||turn>.001));
  if(this.cameraMoving||transitioning)this.lastChange=now;
  this.last={pitch,heading,mode};
  const ceiling=this.device.kind==='discrete'?8:this.device.kind==='software'?3:5;
  if(processing>=ceiling)this.blocked=true;else if(processing<=2)this.blocked=false;
  this.frameAverage=this.frameAverage*.9+Math.min(frameMs,150)*.1;
  if(frameMs>80)this.cooldownUntil=now+1000;
  if(now-this.lastChange<500){this.phase='moving';this.quietSince=null;}
  else if(!ready||pending||processing||this.blocked){this.phase='refining';this.quietSince=null;}
  else{this.quietSince??=now;this.phase=now-this.quietSince>=900?'steady':'refining';}
  // Once the camera has rested, request the final target even while some
  // tiles are still loading. Do not repeatedly revert to the preview profile
  // merely because switching to the final profile creates new pending work.
  this.finalDetail=now-this.lastChange>=1400;
  const profile=(this.finalDetail?'full':this.phase)+':'+key;
  if(profile!==this.profile){
   this.profile=profile;
   const moving=this.phase==='moving',refining=this.phase==='refining'&&!this.finalDetail;
   Object.assign(tileset,{
    immediatelyLoadDesiredLevelOfDetail:!moving&&!refining,
    preferLeaves:!moving&&!refining,
    progressiveResolutionHeightFraction:moving?.3:refining?.15:0,
    foveatedScreenSpaceError:moving||refining,
    foveatedConeSize:moving?.3:.5,foveatedTimeDelay:moving?.3:refining?.1:0,
    dynamicScreenSpaceError:moving||refining||key!=='ultra',
    dynamicScreenSpaceErrorFactor:moving?6:refining?2:1,
    cullRequestsWhileMoving:moving||key!=='ultra',cullRequestsWhileMovingMultiplier:moving?30:10
   });
  }
  if(this.blocked){this.setLimit(0);return;}
  // Keep useful parallel work in flight. No fixed timer closes every slot
  // between batches: measured frame pressure and decoder backlog do the
  // throttling, using a hardware-appropriate ceiling.
  let limit=this.device.concurrency;
  if(this.phase==='moving')limit=Math.min(limit,this.device.discrete?2:1);
  if(this.frameAverage>32||now<this.cooldownUntil)limit=Math.min(limit,2);
  if(this.device.software||this.frameAverage>50)limit=1;
  this.setLimit(limit);
 }
 get allowPrefetch(){return this.phase==='steady'&&!this.blocked;}
 get label(){return this.blocked?'分批处理细节':this.phase==='moving'?'视角调整 · 预览优先':this.phase==='refining'?'逐步补齐细节':'视野稳定';}
}

export class OrbitTransition{
 constructor(){this.current=null;this.from=null;this.started=0;this.mode=null;this.active=false;}
 sample(target,mode,now){
  if(!this.current||mode===2||this.mode===2){this.current={...target};this.from=null;this.active=false;}
  else if(this.mode!==mode){this.from={...this.current};this.started=now;this.active=true;}
  this.mode=mode;
  if(this.active){
   const t=Math.min(1,(now-this.started)/700),blend=t*t*(3-2*t);
   const dh=Math.atan2(Math.sin(target.heading-this.from.heading),Math.cos(target.heading-this.from.heading));
   this.current={heading:this.from.heading+dh*blend,pitch:this.from.pitch+(target.pitch-this.from.pitch)*blend,range:this.from.range+(target.range-this.from.range)*blend,zOffset:this.from.zOffset+(target.zOffset-this.from.zOffset)*blend};
   if(t===1){this.active=false;this.from=null;}
  }else this.current={...target};
  return this.current;
 }
 reset(){this.current=null;this.from=null;this.mode=null;this.active=false;}
}
