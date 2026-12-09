export function classifyRenderer(name='unknown'){
 const software=/swiftshader|warp|basic render|software|llvmpipe/i.test(name);
 const discrete=!software&&/nvidia|geforce|quadro|radeon[^,]*\brx\s*\d/i.test(name);
 return {name,software,discrete,kind:software?'software':discrete?'discrete':'integrated',concurrency:software?1:discrete?4:2};
}
export function inspectRenderer(canvas){
 try{
  const gl=canvas.getContext('webgl2')||canvas.getContext('webgl')||canvas.getContext('experimental-webgl');
  if(!gl)return classifyRenderer('WebGL unavailable');
  const extension=gl.getExtension('WEBGL_debug_renderer_info');
  return classifyRenderer(extension?gl.getParameter(extension.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER));
 }catch{return classifyRenderer('unknown');}
}
