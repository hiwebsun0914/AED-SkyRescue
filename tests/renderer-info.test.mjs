import {test} from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {classifyRenderer,inspectRenderer} from '../src/renderer-info.js';
import {browserArguments} from '../tools/browser-launch.mjs';
test('NVIDIA hardware, Intel integrated, and software backends get distinct budgets',()=>{
 assert.equal(classifyRenderer('ANGLE (NVIDIA GeForce RTX 4070 Laptop GPU, D3D11)').concurrency,4);
 assert.equal(classifyRenderer('ANGLE (Intel UHD Graphics, D3D11)').concurrency,2);
 for(const name of ['ANGLE (Microsoft Basic Render Driver, D3D11)','SwiftShader Device','d3d11-warp-webgl'])assert.equal(classifyRenderer(name).software,true);
});
test('renderer inspection reads the actual canvas context and fails safely without the extension',()=>{
 const canvas={getContext:type=>type==='webgl'?{getExtension:()=>({UNMASKED_RENDERER_WEBGL:1}),getParameter:()=>'ANGLE NVIDIA RTX 4070 D3D11'}:null};
 assert.equal(inspectRenderer(canvas).discrete,true);
 assert.equal(inspectRenderer({getContext(){throw Error('blocked');}}).concurrency,2);
});
test('dedicated launcher isolates the profile and asks for real high-performance D3D11',()=>{
 const args=browserArguments('F:/Travel2SYSU','http://localhost:4180/');
 assert.ok(args.includes('--user-data-dir='+path.join('F:/Travel2SYSU','.browser-profile')));
 assert.ok(args.includes('--force-high-performance-gpu'));assert.ok(args.includes('--use-angle=d3d11'));
 assert.ok(!args.some(arg=>arg.includes('warp')||arg.includes('swiftshader')));
});
