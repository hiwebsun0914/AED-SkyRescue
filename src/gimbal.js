import {axisValue,clamp} from './flight.js';
export class GimbalCamera {
 constructor(){this.reset();}
 reset(){this.pitches=[-38,-88,-10];}
 pitch(mode){return this.pitches[mode]??this.pitches[0];}
 update(raw,dt,mode,{enabled=true,invert=false,speed=40}={}){
  if(!enabled||!Number.isFinite(raw))return this.pitch(mode);
  const rate=axisValue(raw,0,.08,invert);
  this.pitches[mode]=clamp(this.pitch(mode)+rate*clamp(speed,5,90)*clamp(dt,0,.1),-90,0);
  return this.pitch(mode);
 }
}
