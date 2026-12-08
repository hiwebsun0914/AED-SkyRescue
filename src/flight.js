export const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function axisValue(raw=0, center=0, deadzone=.08, invert=false) {
  const v=clamp(raw-center,-1,1), a=Math.abs(v);
  return a<=deadzone?0:Math.sign(v)*(a-deadzone)/(1-deadzone)*(invert?-1:1);
}
export function newFlight(home={x:0,y:0,z:0}) {
  return {x:home.x,y:home.y,z:home.z+2.5,vx:0,vy:0,vz:0,yaw:0,battery:100,time:300,hold:0,travel:0};
}
export function stepFlight(s,c,dt,{wind=false,fine=false,hover=false,positionHold=false}={}) {
  dt=clamp(dt,0,.05);
  if(hover||positionHold){
    // Hold exact position and heading, even with wind or previous momentum.
    s.vx=s.vy=s.vz=0;if(hover)s.hold=0;
    s.time=Math.max(0,s.time-dt);s.battery=Math.max(0,s.battery-dt*.025);
    return s;
  }
  s.yaw += c.yaw * 1.3 * dt;
  const max=fine?4:16, smooth=1-Math.exp(-3*dt);
  const tx=(Math.sin(s.yaw)*c.forward+Math.cos(s.yaw)*c.right)*max+(wind?.55:0);
  const ty=(Math.cos(s.yaw)*c.forward-Math.sin(s.yaw)*c.right)*max+(wind?.25:0);
  s.vx+=(tx-s.vx)*smooth;s.vy+=(ty-s.vy)*smooth;s.vz+=(c.up*(fine?2:5)-s.vz)*smooth;
  s.x+=s.vx*dt;s.y+=s.vy*dt;s.z+=s.vz*dt;
  s.travel+=Math.hypot(s.vx,s.vy)*dt;s.time=Math.max(0,s.time-dt);
  s.battery=Math.max(0,s.battery-dt*(.025+Math.hypot(s.vx,s.vy)*.002+Math.abs(s.vz)*.004));
  return s;
}
export function deliveryStatus(s,t) {
  const distance=Math.hypot(s.x-t.x,s.y-t.y),height=s.z-t.z,speed=Math.hypot(s.vx,s.vy,s.vz);
  return {distance,height,speed,ready:distance<=7 && height>=2 && height<=10 && speed<2.5};
}
export function advanceDrop(s,target,pressed,dt) {
  s.hold=pressed&&deliveryStatus(s,target).ready?s.hold+dt:0;
  return s.hold>=2.5;
}
