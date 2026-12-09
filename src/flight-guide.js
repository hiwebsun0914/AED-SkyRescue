export const TAKEOFF_HEIGHT = 4;
export const FLIGHT_LESSONS=[
 {id:'yaw-left',title:'左平转',axis:'yaw',sign:-1,stick:'left',arrow:'←',caption:'左摇杆向左',keyboard:'A'},
 {id:'yaw-right',title:'右平转',axis:'yaw',sign:1,stick:'left',arrow:'→',caption:'左摇杆向右',keyboard:'D'},
 {id:'forward',title:'前进',axis:'forward',sign:1,stick:'right',arrow:'↑',caption:'右摇杆向上',keyboard:'↑'},
 {id:'backward',title:'后退',axis:'forward',sign:-1,stick:'right',arrow:'↓',caption:'右摇杆向下',keyboard:'↓'},
 {id:'left',title:'左飞',axis:'right',sign:-1,stick:'right',arrow:'←',caption:'右摇杆向左',keyboard:'←'},
 {id:'right',title:'右飞',axis:'right',sign:1,stick:'right',arrow:'→',caption:'右摇杆向右',keyboard:'→'},
 {id:'camera-up',title:'镜头抬头',axis:'dial',sign:1,stick:'dial',arrow:'↑',caption:'左后拨轮 · 抬头',keyboard:'PageUp'},
 {id:'camera-down',title:'镜头俯视',axis:'dial',sign:-1,stick:'dial',arrow:'↓',caption:'左后拨轮 · 俯视',keyboard:'PageDown'}
];
export class FlightGuide {
 constructor(){this.reset();}
 reset(){this.airborne=false;this.enabled=true;this.index=0;this.held=0;this.waitingRelease=true;this.cooldown=0;this.previousPitch=null;this.previousCameraMode=null;}
 replay(){this.enabled=true;this.index=0;this.held=0;this.waitingRelease=true;this.cooldown=0;this.previousPitch=null;this.previousCameraMode=null;}
 skip(){this.enabled=false;this.held=0;}
 get lesson(){return this.enabled?FLIGHT_LESSONS[this.index]:undefined;}
 update({status,height=0,controls={},dial=0,cameraPitch,cameraMode=0,dt=0,blocked=false}){
  const pitchDelta=Number.isFinite(cameraPitch)&&this.previousPitch!==null&&this.previousCameraMode===cameraMode?cameraPitch-this.previousPitch:0;
  this.previousPitch=Number.isFinite(cameraPitch)?cameraPitch:null;
  this.previousCameraMode=cameraMode;
  if(status==='running'&&height>=TAKEOFF_HEIGHT)this.airborne=true;
  if(status!=='running'||!this.airborne||blocked){this.held=0;return;}
  this.cooldown=Math.max(0,this.cooldown-Math.min(dt,.1));
  const centered=Object.values(controls).every(v=>Math.abs(v)<.18)&&Math.abs(dial)<.18;
  if(this.waitingRelease){if(centered)this.waitingRelease=false;return;}
  const lesson=this.lesson;if(!lesson||this.cooldown)return;
  const isolated=['yaw','right','forward'].every(k=>k===lesson.axis||Math.abs(controls[k]||0)<.35);
  const performed=lesson.axis==='dial'?Math.abs(dial)>.2&&pitchDelta*lesson.sign>.01:(controls[lesson.axis]||0)*lesson.sign>.55;
  if(performed&&isolated){
   this.held+=lesson.axis==='dial'?Math.abs(pitchDelta)/10:Math.min(dt,.1);
   if(this.held>=.6){this.index++;this.held=0;this.waitingRelease=true;this.cooldown=.45;}
  }else this.held=0;
 }
 phase({status,height=0,armed=false,blocked=false}){
  if(status==='running'&&height>=TAKEOFF_HEIGHT)this.airborne=true;
  if(blocked||status==='error')return 'hidden';
  if(status==='loading')return 'loading';
  if(status==='ready')return armed?'release':'start';
  if(status!=='running')return 'hidden';
  if(!this.airborne)return 'takeoff';
  return this.cooldown?'hidden':this.lesson?.id||'hidden';
 }
}
