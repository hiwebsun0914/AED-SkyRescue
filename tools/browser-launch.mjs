import path from 'node:path';
export function browserArguments(root,url){
 return [`--user-data-dir=${path.join(root,'.browser-profile')}`,'--force-high-performance-gpu','--use-angle=d3d11','--no-first-run','--no-default-browser-check','--new-window',url];
}
