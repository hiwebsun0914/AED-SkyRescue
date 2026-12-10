import {clamp} from './flight.js';
const xy=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
export function rescueCorridors(home,target){
 const length=xy(home,target),dx=(target.x-home.x)/(length||1),dy=(target.y-home.y)/(length||1),distance=Math.min(40,length*.3);
 const near={x:target.x-dx*distance,y:target.y-dy*distance,z:target.z+20};
 return [0,70,-70].map(offset=>{
  const middle={x:(home.x+near.x)/2-dy*offset,y:(home.y+near.y)/2+dx*offset};
  const points=[];for(const [a,b]of [[home,middle],[middle,near]])for(let i=0;i<5;i++)points.push({x:a.x+(b.x-a.x)*i/4,y:a.y+(b.y-a.y)*i/4});
  return {offset,near,middle,points,length:xy(home,middle)+xy(middle,near)};
 });
}
export function planRescue(home,target,corridors=rescueCorridors(home,target),heights=[]){
 const choices=corridors.map((corridor,i)=>{
  const valid=(heights[i]||[]).filter(Number.isFinite),max=Math.max(home.z,target.z,...valid);
  const cruise=max+(valid.length>=corridor.points.length*.6?35:75);
  const approach=Math.max(target.z+20,Number.isFinite(heights[i]?.at(-1))?heights[i].at(-1)+16:target.z+20);
  return {...corridor,cruise,approach,sampled:valid.length,cost:corridor.length+Math.max(0,cruise-home.z)*3};
 }).sort((a,b)=>a.cost-b.cost);
 const best=choices[0],waypoints=[{x:home.x,y:home.y,z:home.z+2.5},{x:home.x,y:home.y,z:best.cruise},{...best.middle,z:best.cruise},{...best.near,z:best.cruise},{...best.near,z:best.approach}];
 return {waypoints,cruise:best.cruise,near:waypoints.at(-1),distance:waypoints.slice(1).reduce((sum,p,i)=>sum+Math.hypot(p.x-waypoints[i].x,p.y-waypoints[i].y,p.z-waypoints[i].z),0),sampled:best.sampled,offset:best.offset};
}
export class RescueAutopilot{
 constructor(){this.reset();}
 reset(){this.plan=null;this.index=1;this.phase='pending';this.landingHold=0;this.descentSeen=false;}
 begin(plan){this.plan=plan;this.index=1;this.phase='automatic';this.landingHold=0;this.descentSeen=false;}
 step(flight,dt){
  if(this.phase!=='automatic'||!this.plan)return false;
  const goal=this.plan.waypoints[this.index],dx=goal.x-flight.x,dy=goal.y-flight.y,dz=goal.z-flight.z,horizontal=Math.hypot(dx,dy),distance=Math.hypot(horizontal,dz);
  if(distance<.65){Object.assign(flight,{x:goal.x,y:goal.y,z:goal.z,vx:0,vy:0,vz:0});this.index++;if(this.index>=this.plan.waypoints.length){this.phase='handoff';return true;}return false;}
  const speed=Math.min(24,horizontal*.9),vertical=clamp(dz*1.1,-5,7),smooth=1-Math.exp(-3*dt);
  flight.vx+=((horizontal?dx/horizontal*speed:0)-flight.vx)*smooth;flight.vy+=((horizontal?dy/horizontal*speed:0)-flight.vy)*smooth;flight.vz+=(vertical-flight.vz)*smooth;
  const move={x:flight.vx*dt,y:flight.vy*dt,z:flight.vz*dt};
  flight.x+=Math.abs(move.x)>Math.abs(dx)?dx:move.x;flight.y+=Math.abs(move.y)>Math.abs(dy)?dy:move.y;flight.z+=Math.abs(move.z)>Math.abs(dz)?dz:move.z;
  if(horizontal>3){const yaw=Math.atan2(dx,dy),delta=Math.atan2(Math.sin(yaw-flight.yaw),Math.cos(yaw-flight.yaw));flight.yaw+=delta*(1-Math.exp(-2*dt));}
  flight.travel+=Math.hypot(move.x,move.y);return false;
 }
 takeover(controls,connected){if(this.phase!=='handoff')return {ok:false,reason:'尚未到达人工接管点'};if(!connected)return {ok:false,reason:'请连接遥控器，或在设置中选择键盘练习'};if(Object.values(controls).some(v=>Math.abs(v)>.18))return {ok:false,reason:'请先松开双杆回中，再确认接管'};this.phase='manual';this.landingHold=0;this.descentSeen=false;return {ok:true};}
 landing(flight,target,controls,dt,{blocked=false}={}){
  const distance=xy(flight,target),height=flight.z-target.z,speed=Math.hypot(flight.vx,flight.vy,flight.vz);
  if(this.phase!=='manual'||blocked){this.landingHold=0;return false;}
  if(controls.up<-.12)this.descentSeen=true;
  const stable=distance<=6&&height>=.5&&height<=1.8&&speed<.7&&this.descentSeen;
  this.landingHold=stable?this.landingHold+dt:0;
  if(this.landingHold>=1.2){this.phase='landed';flight.vx=flight.vy=flight.vz=0;return true;}return false;
 }
 get progress(){if(!this.plan)return 0;return this.phase==='automatic'?Math.min(.99,this.index/(this.plan.waypoints.length-1)):1;}
}
