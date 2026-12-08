import {deliveryStatus} from './flight.js';
export function deliveryView(s,target,{running=false,paused=false,offline=false,active=false}={}){
 const d=target?deliveryStatus(s,target):null;
 if(!running)return {state:'idle',disabled:true,label:'开始训练后可投递',hint:'投递点上方 2–10 m，中心半径 7 m'};
 if(paused)return {state:'idle',disabled:true,label:'训练已暂停',hint:'继续训练后可投递'};
 if(offline)return {state:'offline',disabled:true,label:'输入延迟 · 悬停',hint:'恢复连接后可投递'};
 if(active)return {state:'active',disabled:true,label:'正在投递 AED…',hint:'无人机自动悬停，约 2.5 秒完成'};
 if(!d||d.distance>7)return {state:'outside',disabled:true,label:'未进入投递范围',hint:`距投递点 ${d?Math.round(d.distance):'—'} m · 请继续靠近`};
 if(d.height<2||d.height>10)return {state:'align',disabled:true,label:'已到范围 · 调整高度',hint:`当前距平台 ${d.height.toFixed(1)} m · 请保持 2–10 m`};
 if(d.speed>=2.5)return {state:'align',disabled:true,label:'已到范围 · 请减速',hint:`当前速度 ${d.speed.toFixed(1)} m/s · 请低于 2.5 m/s`};
 return {state:'ready',disabled:false,label:'投递 AED',hint:'已到投递位置 · 按拍照键或点击此按钮'};
}
export function dropPressed({source,keyboard=false,remote=false,previous=false}){
 const held=source==='keyboard'?keyboard:remote;
 return {held,trigger:held&&!previous};
}
