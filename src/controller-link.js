// Input freshness controls flight; transport/port health controls status messages.
// A missed browser request is not a USB disconnect.
export class ControllerLink{
 constructor(){this.packet=null;this.received=-Infinity;this.errors=0;this.messages=0;this.transport='SSE';}
 ingest(packet,now){
  if(!packet||!Array.isArray(packet.axes)||packet.axes.length<4||packet.axes.some(v=>!Number.isFinite(v)||Math.abs(v)>1))return false;
  this.packet=packet;this.received=now;this.messages++;return true;
 }
 transportError(){this.errors++;}
 snapshot(now){
  const p=this.packet||{},elapsed=Math.max(0,now-this.received);
  const age=elapsed+Math.max(0,p.ageMs||0);
  const usable=p.connected===true&&age<600;
  const portOpen=p.serialOpen??p.connected===true;
  const linked=usable||(portOpen&&age<2000);
  return {...p,connected:usable,linked,portKnown:age<600,portOpen,delayed:linked&&!usable,
   axes:usable?p.axes:[0,0,0,0],buttons:usable?(p.buttons||[]):[],dial:usable?(p.dial||0):0,
   ageMs:Number.isFinite(age)?Math.round(age):null,
   messages:this.messages,transportErrors:this.errors,transport:this.transport};
 }
}

export function streamController(link,{onPacket=()=>{}}={}){
 const url=new URL(location.href);url.port=String(Number(location.port||80)+2);url.pathname='/stream';url.search='';url.hash='';
 const stream=new EventSource(url.href);
 stream.onmessage=event=>{try{if(link.ingest(JSON.parse(event.data),performance.now()))onPacket();}catch{}};
 // EventSource retries automatically. Keep the last sample's original receipt
 // time: errors never refresh stale input or falsely report a USB removal.
 stream.onerror=()=>link.transportError();
 return stream;
}
