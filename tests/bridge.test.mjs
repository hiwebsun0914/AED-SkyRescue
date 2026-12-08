import {test} from 'node:test';
import assert from 'node:assert/strict';
import {acceptInput,inputSnapshot} from '../src/bridge-state.mjs';
test('explicit disconnected heartbeat immediately neutralizes old stick positions',()=>{
 const offline=acceptInput({axes:[1,-1,1,-1],buttons:[true],connected:false},1000);
 assert.equal(offline.connected,false);assert.deepEqual(offline.axes,[0,0,0,0]);assert.deepEqual(offline.buttons,[]);
});
test('UDP age and process loss cannot leave active stick positions',()=>{
 const online=acceptInput({axes:[1,0,0,0],buttons:[true],connected:true,source:'dji-serial',raw:[1024,1024,1024,1024,1024]},1000);
 assert.equal(inputSnapshot(online,1599).connected,true);
 assert.equal(inputSnapshot(online,1600).connected,false);
 assert.deepEqual(inputSnapshot(online,1601).axes,[0,0,0,0]);
 assert.deepEqual(inputSnapshot(online,1601).buttons,[]);
 assert.equal(inputSnapshot(online,999).connected,false);
});
test('invalid UDP packets never refresh connection state',()=>{
 for(const packet of [null,{}, {axes:[0,0,0]}, {axes:[0,0,0,2]}, {axes:[0,0,NaN,0]}, {axes:[0,0,'1',0]}])assert.equal(acceptInput(packet),null);
 assert.equal(acceptInput({axes:[0,0,0,0]}).connected,true);
});
