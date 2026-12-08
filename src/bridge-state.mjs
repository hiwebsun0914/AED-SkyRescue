export function acceptInput(packet,now=Date.now()){
 if(!packet || !Array.isArray(packet.axes)||packet.axes.length<4||packet.axes.length>16||packet.axes.some(v=>!Number.isFinite(v)||Math.abs(v)>1))return null;
 const connected=packet.connected!==false;
 return {connected,time:now,axes:connected?packet.axes:packet.axes.map(()=>0),
  dial:connected&&Number.isFinite(packet.dial)?Math.max(-1,Math.min(1,packet.dial)):0,
  buttons:connected&&Array.isArray(packet.buttons)?packet.buttons.slice(0,32).map(Boolean):[],
  source:typeof packet.source==='string'?packet.source.slice(0,40):'external-udp',
  serialOpen:typeof packet.serialOpen==='boolean'?packet.serialOpen:connected,
  telemetryAgeMs:Number.isFinite(packet.telemetryAgeMs)?packet.telemetryAgeMs:null,
  buttonPackets:Number.isFinite(packet.buttonPackets)?packet.buttonPackets:0,
  buttonMask:Number.isFinite(packet.buttonMask)?packet.buttonMask:0,
  buttonAgeMs:Number.isFinite(packet.buttonAgeMs)?packet.buttonAgeMs:null,
  port:typeof packet.port==='string'?packet.port.slice(0,40):'',
  message:typeof packet.message==='string'?packet.message.slice(0,400):'',
  raw:Array.isArray(packet.raw)&&packet.raw.length===5&&packet.raw.every(Number.isFinite)?packet.raw:[],
  rate:Number.isFinite(packet.rate)?packet.rate:0,packets:Number.isFinite(packet.packets)?packet.packets:0,
  invalid:Number.isFinite(packet.invalid)?packet.invalid:0};
}
export function inputSnapshot(state,now=Date.now()){
 const connected=Boolean(state.connected&&now-state.time<600&&now>=state.time);
 return {...state,ageMs:Math.max(0,now-state.time),connected,dial:connected?(state.dial||0):0,axes:connected?state.axes:[0,0,0,0],buttons:connected?state.buttons:[]};
}
