// Geometry error is measured against CSS pixels, independent of render scale.
export const qualityPresets={
 smooth:{label:'流畅精细',error:.12,memory:2048,scale:1,minScale:.85,maxScale:1,target:50},
 high:{label:'高清',error:.06,memory:2560,scale:1,minScale:.95,maxScale:1,target:45},
 ultra:{label:'源数据最高层',error:.01,memory:3072,scale:1,minScale:1,maxScale:1,target:0}
};
export function setRenderScale(viewer,tileset,p,scale){
 viewer.resolutionScale=scale;
 // Cesium 1.87 uses drawing-buffer height for SSE. Compensate when reducing
 // raster resolution so nearby geometry does not silently become coarser.
 tileset.maximumScreenSpaceError=p.error*scale;
 viewer.scene.requestRender();
}
export function applyQuality(viewer,tileset,key){
 const p=qualityPresets[key]||qualityPresets.smooth;
 Object.assign(tileset,{maximumMemoryUsage:p.memory,
  skipLevelOfDetail:true,baseScreenSpaceError:256,skipScreenSpaceErrorFactor:8,skipLevels:1,
  immediatelyLoadDesiredLevelOfDetail:true,loadSiblings:false,preferLeaves:true,
  dynamicScreenSpaceError:key!=='ultra',dynamicScreenSpaceErrorDensity:.00278,
  dynamicScreenSpaceErrorFactor:1,dynamicScreenSpaceErrorHeightFalloff:.25,
  cullRequestsWhileMoving:key!=='ultra',cullRequestsWhileMovingMultiplier:10,
  foveatedScreenSpaceError:false,foveatedConeSize:1,foveatedTimeDelay:0,
  progressiveResolutionHeightFraction:0,preloadFlightDestinations:true});
 viewer.useBrowserRecommendedResolution=true;
 viewer.scene.requestRenderMode=true;
 viewer.scene.maximumRenderTimeChange=Infinity;
 viewer.scene.postProcessStages.fxaa.enabled=false;
 setRenderScale(viewer,tileset,p,p.scale);
 return p;
}
export class AdaptiveQuality{
 constructor(){this.last=0;this.key=null;this.slow=0;this.fast=0;}
 update({viewer,tileset,key,now,frameMs,moving}){
  const p=qualityPresets[key]||qualityPresets.smooth;
  if(this.key!==key){this.key=key;this.last=now;this.slow=this.fast=0;return;}
  if(now-this.last<1500||!p.target)return;
  this.last=now;
  const scale=viewer.resolutionScale;
  let next=scale;
  if(!moving){this.slow=this.fast=0;next=Math.min(p.maxScale,scale+.05);}
  else if(frameMs>1000/p.target*1.2){this.fast=0;if(++this.slow>=2){next=Math.max(p.minScale,scale-.05);this.slow=0;}}
  else if(frameMs<1000/p.target*.8){this.slow=0;if(++this.fast>=3){next=Math.min(p.maxScale,scale+.05);this.fast=0;}}
  else this.slow=this.fast=0;
  next=Math.round(next*100)/100;
  if(next!==scale)setRenderScale(viewer,tileset,p,next);
 }
}
