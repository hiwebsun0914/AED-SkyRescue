export const qualityPresets={
 smooth:{label:'流畅',error:6,memory:512,scale:.8},
 high:{label:'高清',error:2.5,memory:1024,scale:1},
 ultra:{label:'精细',error:.4,memory:1536,scale:1.25}
};
export function applyQuality(viewer,tileset,key){
 const p=qualityPresets[key]||qualityPresets.high;
 // Draw the centre and coarse tiles first, including while following the drone.
 Object.assign(tileset,{maximumScreenSpaceError:p.error,maximumMemoryUsage:p.memory,
  skipLevelOfDetail:false,preferLeaves:true,dynamicScreenSpaceError:false,
  cullRequestsWhileMoving:false,foveatedScreenSpaceError:key!=='ultra',
  foveatedTimeDelay:0,progressiveResolutionHeightFraction:key==='ultra'?0:.3});
 // Cesium's recommended resolution is already based on CSS pixels.
 viewer.useBrowserRecommendedResolution=true;
 viewer.resolutionScale=p.scale;
 viewer.scene.postProcessStages.fxaa.enabled=false;
 viewer.scene.requestRender();
 return p;
}
