// Study-area screening, independent of regulatory flood boundaries.
function floodHazards(map){
 const service='https://hazards.fema.gov/arcgis/rest/services/public/NFHL/MapServer'
 const toggle=$('nfhl'),status=$('femaStatus'),key=$('femaKey')
 const pane=map.createPane('hazards')
 pane.style.zIndex=410;pane.style.pointerEvents='none'
 const Tiles=L.TileLayer.extend({
  getTileUrl({x,y,z}){
   const extent=20037508.342789244,size=2*extent/2**z
   const left=x*size-extent,top=extent-y*size
   return service+'/export?'+new URLSearchParams({bbox:[left,top-size,left+size,top],bboxSR:3857,imageSR:3857,
    size:'512,512',dpi:90,layers:'show:28',format:'png32',transparent:true,f:'image'})
  }
 })
 const tiles=new Tiles('',{pane:'hazards',minZoom:13,maxZoom:19,noWrap:true,opacity:.77,updateWhenIdle:true,
  attribution:'<a href="https://msc.fema.gov/portal/home">FEMA NFHL</a>'})
 let failed=false
 function info(){
  status.textContent=!toggle.checked?'':map.getZoom()<13?'Zoom to level 13 or closer for FEMA zones.':
   failed?'Some FEMA tiles failed. Toggle to retry.':tiles.isLoading()?'Loading FEMA zones…':'Blank areas may lack coverage. Verify with FEMA.'
 }
 tiles.on('loading',()=>{failed=false;info()}).on('tileerror',()=>{failed=true;info()}).on('load',info)
 map.on('zoomend',info)
 toggle.onchange=async()=>{
  key.hidden=!toggle.checked
  if(!toggle.checked){tiles.remove();info();return}
  tiles.addTo(map);info()
  if(key.childElementCount)return
  try{
   const data=await (await fetch(service+'/legend?f=json',{signal:AbortSignal.timeout(12000)})).json()
   for(const item of data.layers.find(l=>l.layerId===28).legend){
    const row=document.createElement('div'),img=new Image()
    img.src='data:image/png;base64,'+item.imageData;img.alt='';img.width=21;img.height=17
    row.append(img,' '+item.label);key.append(row)
   }
  }catch{key.textContent='FEMA legend unavailable.'}
 }
}

function valleyWidths(profile,grade,step){
 // Two sides sampled independently. Bridge short bumps, not sustained valley walls.
 const threshold=1.5+2.5/(1+grade/.003)
 function side(values){
  let high=0,low=0,flat=0,open=true,missing=false
  for(let i=0;i<values.length;i++){
   const v=values[i],d=(i+1)*step
   if(!Number.isFinite(v)){missing=true;break}
   if(open&&Math.abs(v)<=.5)flat=d
   else open=false
   if(v>threshold){if(++high===3)break}
   else{high=0;low=d}
  }
  return {low,flat,missing,cap:low>=values.length*step-step}
 }
 const sides=profile.map(side)
 // Broad, flat channel floors warrant more shoulder on both banks.
 const shoulder=Math.min(150,20+.25*(sides[0].flat+sides[1].flat))
 return sides.map(s=>({...s,width:Math.min(1000,Math.max(50,s.low+shoulder))}))
}

async function valleyBoundary(feature,signal){
 if(!window.turf||!window.GeoTIFF)throw Error('Terrain libraries unavailable. Reload or use fixed width.')
 const parts=feature.geometry.type==='LineString'?[feature.geometry.coordinates]:feature.geometry.coordinates
 if(parts.length!==1)throw Error('Trace or draw one continuous reach.')
 const line=turf.lineString(parts[0]),len=turf.length(line,{units:'meters'})
 if(!(len>=10&&len<=40000))throw Error('Use a reach between 10 m and 40 km.')
 const [w,s,e,n]=turf.bbox(line),mx=111320*Math.cos((s+n)*Math.PI/360),my=111320
 const box=[w-1100/mx,s-1100/my,e+1100/mx,n+1100/my]
 const sx=(e-w)*mx+2200,sy=(n-s)*my+2200
 const step=Math.max(10,Math.ceil(Math.sqrt(sx*sy/2800000)),Math.ceil(Math.max(sx,sy)/3900))
 const cols=Math.ceil(sx/step),rows=Math.ceil(sy/step)
 const url='https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer/exportImage?'+
  new URLSearchParams({bbox:box.join(','),bboxSR:4326,imageSR:4326,size:[cols,rows].join(','),format:'tiff',
   pixelType:'F32',interpolation:'RSP_BilinearInterpolation',adjustAspectRatio:false,f:'image'})
 const res=await fetch(url,{signal:AbortSignal.any([signal,AbortSignal.timeout(40000)])})
 if(!res.ok)throw Error('USGS terrain request failed.')
 const dem=await (await GeoTIFF.fromArrayBuffer(await res.arrayBuffer())).getImage()
 const [x0,y0]=dem.getOrigin(),[dx,dy]=dem.getResolution(),nodata=dem.getGDALNoData()
 const [grid]=await dem.readRasters({samples:[0]})
 function z([x,y]){
  const i=Math.floor((x-x0)/dx),j=Math.floor((y-y0)/dy)
  if(i<0||j<0||i>=dem.getWidth()||j>=dem.getHeight())return NaN
  const h=grid[j*dem.getWidth()+i]
  return h===nodata||h< -150||h>5000?NaN:h
 }
 const sample=d=>turf.along(line,Math.min(len,Math.max(0,d)),{units:'meters'}).geometry.coordinates
 const count=Math.max(2,Math.ceil(len/Math.max(60,len/460)))
 const stations=Array.from({length:count+1},(_,i)=>{
  const d=len*i/count,p=sample(d),a=sample(d-35),b=sample(d+35)
  const u=(b[0]-a[0])*mx,v=(b[1]-a[1])*my,norm=Math.hypot(u,v)
  if(!norm)throw Error('Check the centerline for a folded or repeated segment.')
  const at=r=>[p[0]-v/norm*r/mx,p[1]+u/norm*r/my]
  return {d,p,at,h:z(p)}
 })
 if(stations.some(o=>!Number.isFinite(o.h)))throw Error('USGS terrain has gaps along the reach.')
 const median=vs=>vs.sort((a,b)=>a-b)[Math.floor(vs.length/2)]
 function nearby(i,r){return stations.slice(Math.max(0,i-r),i+r+1)}
 stations.forEach((o,i)=>o.base=median(nearby(i,1).map(q=>q.h)))
 const span=Math.max(1,Math.round(250*count/len))
 stations.forEach((o,i)=>{
  const window=nearby(i,span),a=window[0],b=window.at(-1)
  o.grade=Math.abs(a.base-b.base)/(b.d-a.d)
  const profile=[1,-1].map(sign=>Array.from({length:Math.floor(1000/step)},(_,k)=>z(o.at(sign*step*(k+1)))-o.base))
  o.sides=valleyWidths(profile,o.grade,step)
 })
 const shapes=[turf.buffer(line,35,{units:'meters',steps:4})],sections=[]
 for(const [i,o] of stations.entries()){
  const [left,right]=[0,1].map(k=>median(nearby(i,2).map(q=>q.sides[k].width)))
  // Join cross sections with overlapping rounded strips, preserving asymmetric widths.
  const mid=o.at((left-right)/2),radius=(left+right)/2
  const ring=Array.from({length:32},(_,j)=>{
   const angle=j*Math.PI/16,t=Math.cos(angle)*radius,l=Math.sin(angle)*Math.max(55,len/count*.9)
   const u=o.at(t),v=o.at(l)
   return [mid[0]+u[0]-o.p[0]+(v[1]-o.p[1])*my/mx,mid[1]+u[1]-o.p[1]-(v[0]-o.p[0])*mx/my]
  })
  shapes.push(turf.polygon([[...ring,ring[0]]]))
  sections.push({limited:o.sides.some(s=>s.cap||s.missing||s.width===1000),left,right,a:o.at(left),b:o.at(-right),grade:o.grade,d:o.d})
 }
 const merged=turf.union(turf.featureCollection(shapes))
 if(merged?.geometry.type!=='Polygon')throw Error('Could not join valley sections. Shorten the reach.')
 let simple=turf.simplify(merged,{tolerance:Math.min(12,step*.65)/my,highQuality:true})
 const polygon=turf.polygon([simple.geometry.coordinates[0]])
 if(!turf.booleanValid(polygon)||parts[0].some(p=>!turf.booleanPointInPolygon(p,polygon))||turf.lineIntersect(line,polygon).features.length) simple=merged
 const ring=simple.geometry.coordinates[0]
 if(ring.length>10000)throw Error('Shorten the reach.')
 return {ring,sections,step,capped:sections.filter(o=>o.limited).length}
}
