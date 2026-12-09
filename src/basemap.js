export const SATELLITE_URL='https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer';

// Keep an offline earth underneath the satellite layer. Neither provider is
// awaited by the campus/model initialization path.
export function installBasemap(C,viewer,onStatus=()=>{}){
 const state={status:'loading',localLayer:null,satelliteLayer:null,hasSatellite:false,errors:0};
 const report=(status,text)=>{state.status=status;onStatus(text);viewer.scene.requestRender();};
 const local=new C.TileMapServiceImageryProvider({url:'/Cesium/Assets/Textures/NaturalEarthII/',maximumLevel:2,credit:'Natural Earth II'});
 state.localLayer=viewer.imageryLayers.addImageryProvider(local);
 report('local','地球底图：本地全球影像 · 正在连接卫星影像');
 Promise.resolve(local.readyPromise).catch(()=>{
  if(!state.hasSatellite)report('loading','地球底图：正在加载卫星影像');
 });

 // Online imagery has its own host budget, separate from localhost 3D tiles.
 const url=new URL(SATELLITE_URL);
 if(C.RequestScheduler?.requestsByServer)C.RequestScheduler.requestsByServer[`${url.hostname}:443`]=2;
 try{
  const provider=new C.ArcGisMapServerImageryProvider({url:SATELLITE_URL,enablePickFeatures:false,usePreCachedTilesIfAvailable:true});
  const request=provider.requestImage.bind(provider);
  provider.requestImage=(...args)=>{
   const result=request(...args);
   // undefined is Cesium's "try again later" scheduling signal. Preserve it.
   if(!result||typeof result.then!=='function')return result;
   return result.then(image=>{
    if(!state.hasSatellite){state.hasSatellite=true;report('satellite','地球底图：卫星影像已载入');}
    return image;
   });
  };
  provider.errorEvent.addEventListener(error=>{
   state.errors++;error.retry=false;
   if(!state.hasSatellite)report('local','地球底图：在线影像暂不可用 · 使用本地全球底图');
  });
  state.ready=Promise.resolve(provider.readyPromise).then(()=>{
   if(viewer.isDestroyed?.())return;
   state.satelliteLayer=viewer.imageryLayers.addImageryProvider(provider);
   viewer.scene.requestRender();
  }).catch(()=>report('local','地球底图：在线影像暂不可用 · 使用本地全球底图'));
 }catch{report('local','地球底图：在线影像暂不可用 · 使用本地全球底图');state.ready=Promise.resolve();}
 return state;
}
