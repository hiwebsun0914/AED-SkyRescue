// Logical Mode 2 axes: yaw/right positive to the right; up/forward positive up.
export class StartGesture {
 constructor(){this.reset();}
 reset(){this.since=null;this.last=null;this.armed=false;}
 update(c,{enabled,connected,now}){
  if(!enabled||!connected){this.reset();return false;}
  // A long render/input gap cannot count as a continuously held gesture.
  if(this.last!==null&&now-this.last>250)this.reset();
  this.last=now;
  const centered=Object.values(c).every(v=>Number.isFinite(v)&&Math.abs(v)<.15);
  if(this.armed){if(centered){this.reset();return true;}return false;}
  const inward=c.yaw>.75&&c.up<-.75&&c.right<-.75&&c.forward<-.75;
  if(!inward){this.since=null;return false;}
  if(this.since===null)this.since=now;
  if(now-this.since>=1000)this.armed=true;
  return false;
 }
}
