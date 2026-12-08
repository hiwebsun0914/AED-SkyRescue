// Centered input only: protocol smoke test, NOT a DJI USB driver.
import dgram from 'node:dgram';
const socket=dgram.createSocket('udp4');
console.log('Sending centered TEST input to 127.0.0.1:4174. This is not a real controller. Ctrl+C to stop.');
setInterval(()=>socket.send(JSON.stringify({axes:[0,0,0,0],buttons:[]}),4174,'127.0.0.1'),25);
