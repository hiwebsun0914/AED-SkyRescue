import {clamp} from './flight.js';

// Keep visual attitude in the aircraft frame: forward/north, right/east.
// Signed acceleration gives the initial lean; signed velocity supplies the
// smaller drag-compensation lean during steady translation.
export class FlightAttitude{
 constructor(){this.reset();}
 reset(){this.pitch=0;this.roll=0;this.vx=0;this.vy=0;this.initialized=false;}
 update(s,dt,{hold=false}={}){
  dt=clamp(dt,0,.1);
  let ax=0,ay=0;
  if(this.initialized&&dt>0){ax=(s.vx-this.vx)/dt;ay=(s.vy-this.vy)/dt;}
  this.vx=s.vx;this.vy=s.vy;this.initialized=true;
  const sin=Math.sin(s.yaw),cos=Math.cos(s.yaw);
  const forward=s.vx*sin+s.vy*cos,right=s.vx*cos-s.vy*sin;
  const af=ax*sin+ay*cos,ar=ax*cos-ay*sin;
  const limit=22*Math.PI/180;
  const pitch=hold?0:clamp(-Math.atan2(af*.16+forward*.11,9.81),-limit,limit);
  const roll=hold?0:clamp(Math.atan2(ar*.16+right*.11,9.81),-limit,limit);
  const blend=1-Math.exp(-7*dt);
  this.pitch+=(pitch-this.pitch)*blend;this.roll+=(roll-this.roll)*blend;
  return this;
 }
}

// Compose body tilt before the model's mount correction. A heading offset
// must rotate only the mesh, never change which world direction it leans.
export function modelOrientation(C,position,s,attitude,headingOffset=0,result){
 const yaw=C.Quaternion.fromAxisAngle(C.Cartesian3.UNIT_Z,-s.yaw,new C.Quaternion());
 const pitch=C.Quaternion.fromAxisAngle(C.Cartesian3.UNIT_X,attitude.pitch,new C.Quaternion());
 const bank=C.Quaternion.fromAxisAngle(C.Cartesian3.UNIT_Y,attitude.roll,new C.Quaternion());
 const mount=C.Quaternion.fromAxisAngle(C.Cartesian3.UNIT_Z,-headingOffset*Math.PI/180,new C.Quaternion());
 // Base mesh X=east/right, Y=north/forward, Z=up after glTF's axis correction.
 const tilt=C.Quaternion.multiply(pitch,bank,new C.Quaternion());
 const body=C.Quaternion.multiply(yaw,tilt,new C.Quaternion());
 const local=C.Quaternion.multiply(body,mount,new C.Quaternion());
 const frame=C.Matrix4.getMatrix3(C.Transforms.eastNorthUpToFixedFrame(position),new C.Matrix3());
 const fixed=C.Quaternion.fromRotationMatrix(frame,new C.Quaternion());
 return C.Quaternion.multiply(fixed,local,result||new C.Quaternion());
}
