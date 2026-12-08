export const DEFAULT_SPAWN={longitude:113.943480,latitude:22.800142};
// User-supplied WGS84 decimal degrees, longitude first. Convert using the
// loaded model's ENU frame at runtime; never treat degrees as local metres.
export const missionPlans=[
 {id:'hospital',name:'校医院',longitude:113.943346,latitude:22.806724},
 {id:'stadium',name:'体育馆',longitude:113.945712,latitude:22.807732},
 {id:'east-teaching',name:'东教学楼',longitude:113.952581,latitude:22.805824},
 {id:'engineering',name:'工学园',longitude:113.952198,latitude:22.802248}
];
export function missionPosition(plan,C,inverse,height){
 return C.Matrix4.multiplyByPoint(inverse,C.Cartesian3.fromDegrees(plan.longitude,plan.latitude,height),new C.Cartesian3());
}
export function chooseMission(pool,previousId,random=Math.random){
 const eligible=pool.filter(p=>p.id!==previousId);
 const choices=eligible.length?eligible:pool;
 return choices.length?choices[Math.min(choices.length-1,Math.max(0,Math.floor(random()*choices.length)))]:null;
}
