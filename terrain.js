// Native 3DEP pixels, north-up grid. NoData remains distinct from sea level.
const ND=-9999
// Sort intersections once per row instead of testing every vertex per pixel.
function rowMask(y,ring,left,dx,w){
 const cuts=[],mask=new Uint8Array(w)
 for(let i=0,j=ring.length-1;i<ring.length;j=i++){
  const [a,b]=ring[i],[c,d]=ring[j]
  if((b>y)!==(d>y))cuts.push((c-a)*(y-b)/(d-b)+a)
 }
 cuts.sort((a,b)=>a-b)
 let k=0
 for(let i=0;i<w;i++){
  const x=left+(i+.5)*dx
  while(k<cuts.length&&cuts[k]<=x)k++
  mask[i]=k%2
 }
 return mask
}
function inside(x,y,ring){
 let on=false
 for(let i=0,j=ring.length-1;i<ring.length;j=i++){
 const [a,b]=ring[i],[c,d]=ring[j]
 if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)on=!on
 }
 return on
}
// Little-endian, one uncompressed Float32 strip with PixelIsArea and EPSG keys.
function encodeDEM({w,h,left,top,dx,dy,epsg,z}){
 const buf=new ArrayBuffer(512+4*w*h),v=new DataView(buf)
 const short=(i,x)=>v.setUint16(i,x,true),long=(i,x)=>v.setUint32(i,x,true)
 short(0,0x4949);short(2,42);long(4,8)
 const geographic=epsg===4269
 const keys=[1,1,0,4,1024,0,1,geographic?2:1,1025,0,1,1,geographic?2048:3072,0,1,epsg,geographic?2054:3076,0,1,geographic?9102:9001]
 const tags=[[256,4,1,w],[257,4,1,h],[258,3,1,32],[259,3,1,1],[262,3,1,1],[273,4,1,512],[277,3,1,1],[278,4,1,h],[279,4,1,w*h*4],[284,3,1,1],[339,3,1,3],[33550,12,3,256],[33922,12,6,280],[34735,3,keys.length,336],[42113,2,6,400]]
 short(8,tags.length)
 tags.forEach(([id,type,n,value],i)=>{let p=10+12*i;short(p,id);short(p+2,type);long(p+4,n);long(p+8,value)})
 ;[dx,dy,0,0,0,0,left,top,0].forEach((x,i)=>v.setFloat64(256+i*8,x,true))
 keys.forEach((k,i)=>short(336+2*i,k))
 new Uint8Array(buf,400,6).set(new TextEncoder().encode('-9999'))
 z.forEach((x,i)=>v.setFloat32(512+i*4,x,true))
 return buf
}
function shade(z,i,w,sx,sy){
 const near=j=>z[j]===undefined||z[j]===ND?z[i]:z[j]
 const gx=((i%w===w-1?z[i]:near(i+1))-(i%w?near(i-1):z[i]))/(2*sx)
 const gy=(near(i+w)-near(i-w))/(2*sy)
 return Math.max(0,(.707107+.5*(gx+gy))/Math.hypot(1,gx,gy))
}
function initTerrain(map,notify=()=>{}){
 let preset=false,priorResolution,ring,key,overlay,dem,serial=0,editing=false
 const status=t=>$('progress').textContent=t
 function reset(){
 serial++;dem=null;notify(null);overlay?.remove();overlay=null
 $('detailsDEM').hidden=true;$('render').disabled=$('tif').disabled=true
 $('retrieve').disabled=!ring||editing
 status(!ring?'Draw a boundary to retrieve terrain.':editing?'Finish editing to retrieve terrain.':'Select Get terrain for the outlined area. GeoTIFF elevations stay in metres.')
 }
 $('resolution').onchange=reset
 $('retrieve').onclick=async()=>{
 reset();const id=serial
 $('retrieve').disabled=true
 try{
 if(!window.GeoTIFF||!window.proj4)throw Error('Reload to connect to the terrain libraries.')
 const fine=$('resolution').value==='1'
 const xs=ring.map(p=>p[0]),ys=ring.map(p=>p[1])
 const west=Math.min(...xs),east=Math.max(...xs),south=Math.min(...ys),north=Math.max(...ys)
 const midX=(west+east)/2,midY=(south+north)/2
 const bbox=[west,south,east,north].join(',')
 status('Locating USGS 3DEP tiles…')
 let urls=[]
 if(preset)urls=['ipswich-corridor.tif']
 else if(fine){
 if((east-west)*Math.cos(midY*Math.PI/180)>.04||north-south>.04)throw Error('For large areas choose ~10 m or reduce the boundary.')
 // National Map catalog, newest matching project first.
 try{
 const params=new URLSearchParams({datasets:'Digital Elevation Model (DEM) 1 meter',bbox,outputFormat:'JSON'})
 const data=await (await fetch('https://tnmaccess.nationalmap.gov/api/v1/products?'+params,{signal:AbortSignal.timeout(12000)})).json()
 urls=data.items.sort((a,b)=>b.publicationDate.localeCompare(a.publicationDate)).map(i=>i.downloadURL).filter(u=>/^https:\/\/prd-tnm\.s3\.amazonaws\.com\//.test(u))
 }catch{}
 if(midX>-70.91&&midX< -70.88&&midY>42.65&&midY<42.67)urls.push('https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/1m/Projects/MA_CentralEastern_2021_B21/TIFF/USGS_1M_19_x34y473_MA_CentralEastern_2021_B21.tif')
 }else{
 const tile=(midY>=0?'n':'s')+String(Math.abs(Math.ceil(midY))).padStart(2,'0')+(midX<0?'w':'e')+String(Math.abs(Math.floor(midX))).padStart(3,'0')
 urls=['https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/13/TIFF/current/'+tile+'/USGS_13_'+tile+'.tif']
 }
 if(!urls.length)throw Error('No 1 m tile found or catalog unavailable. Try ~10 m.')
 for(const url of new Set(urls.slice(0,8))){
 if(id!==serial)return
 status('Reading the elevation window from USGS…')
 const t=preset?await GeoTIFF.fromArrayBuffer(await (await fetch(url)).arrayBuffer()):await GeoTIFF.fromUrl(url,{blockSize:65536,allowFullFile:false})
 const image=await t.getImage(),keys=image.getGeoKeys(),epsg=keys.ProjectedCSTypeGeoKey||keys.GeographicTypeGeoKey
 const zone=epsg%100
 if(epsg!==4269&&![269,326].includes(Math.floor(epsg/100)))continue
 const crs=epsg===4269?'+proj=longlat +datum=NAD83':'+proj=utm +zone='+zone+' +datum='+(epsg<30000?'NAD83':'WGS84')+' +units=m'
 const tr=proj4('EPSG:4326',crs)
 const pts=ring.map(p=>tr.forward(p)),xx=pts.map(p=>p[0]),yy=pts.map(p=>p[1])
 const [ox,oy]=image.getOrigin(),[dx,neg]=image.getResolution(),dy=-neg
 const x=preset?0:Math.floor((Math.min(...xx)-ox)/dx),y=preset?0:Math.floor((oy-Math.max(...yy))/dy)
 const x2=preset?image.getWidth():Math.ceil((Math.max(...xx)-ox)/dx),y2=preset?image.getHeight():Math.ceil((oy-Math.min(...yy))/dy)
 if(x<0||y<0||x2>image.getWidth()||y2>image.getHeight())continue
 const w=x2-x,h=y2-y,left=ox+x*dx,top=oy-y*dy
 if(w*h>4000000||Math.max(w,h)>4096)throw Error('Reduce or simplify the boundary. Maximum 4 million cells.')
 const [z]=await image.readRasters({window:[x,y,x2,y2],samples:[0]})
 if(id!==serial)return
 let min=Infinity,max=-Infinity,count=0,holes=0
 const nodata=image.getGDALNoData()
 for(let j=0;j<h;j++){
 const mask=preset?null:rowMask(top-(j+.5)*dy,pts,left,dx,w)
 for(let k=0;k<w;k++){
 const i=j*w+k
 if(preset&&z[i]===ND)continue
 if(!preset&&!mask[k])z[i]=ND
 else if(!Number.isFinite(z[i])||z[i]===nodata||z[i]<-12000){holes++;z[i]=ND}
 else{min=Math.min(min,z[i]);max=Math.max(max,z[i]);count++}
 }
 }
 if(!count)continue
 dem={corridor:preset,w,h,left,top,dx,dy,epsg,z,min,max,tr,midY}
 $('sourceDEM').textContent=preset?'Corridor GeoTIFF ↓':'Source tile ↗'
 $('sourceDEM').href=url
 $('metadata').textContent=w+' × '+h+' cells · EPSG '+epsg+' · NoData −9999'
 $('detailsDEM').hidden=false;$('render').disabled=$('tif').disabled=false
 $('render').selectedIndex=0
 paint();notify(dem)
 status(count.toLocaleString()+' elevation cells clipped'+(holes?' · '+holes+' missing inside boundary':'')+' · USGS 3DEP')
 return
 }
 throw Error('Boundary crosses a tile edge or lacks coverage. Try a smaller area or ~10 m.')
 }catch(e){if(id===serial)status(e.message+' Check USGS coverage and retry.')}
 finally{if(id===serial)$('retrieve').disabled=editing}
 }
 function paint(){
 overlay?.remove()
 const mode=$('render').selectedIndex
 if(!dem||mode===3)return
 const {w,h,left,top,dx,dy,epsg,z,min,max,tr,midY}=dem
 const sx=epsg===4269?dx*111320*Math.cos(midY*Math.PI/180):dx,sy=epsg===4269?dy*111130:dy
 const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h
 const ctx=canvas.getContext('2d'),img=ctx.createImageData(w,h)
 const stops=[[22,88,121],[89,174,157],[214,214,144],[181,135,92],[255,246,224]]
 for(let i=0;i<z.length;i++){
 if(z[i]===ND)continue
 const v=4*(z[i]-min)/(max-min||1),q=Math.min(3,Math.floor(v)),s=shade(z,i,w,sx,sy)
 for(let c=0;c<3;c++)img.data[4*i+c]=mode===2?255*s:(stops[q][c]+(stops[q+1][c]-stops[q][c])*(v-q))*(mode===1?1:.35+.9*s)
 img.data[4*i+3]=255
 }
 ctx.putImageData(img,0,0)
 // Rotate the preview to web north using the three projected corners.
 const corner=(x,y)=>L.CRS.EPSG3857.project(L.latLng(...tr.inverse([left+x*dx,top-y*dy]).reverse()))
 const a=corner(0,0),b=corner(w,0),c=corner(0,h),d=corner(w,h)
 const bounds=L.bounds([a,b,c,d]),m=bounds.min,M=bounds.max
 const out=document.createElement('canvas');out.width=w;out.height=h
 const g=out.getContext('2d'),u=w/(M.x-m.x),v=h/(M.y-m.y)
 g.setTransform((b.x-a.x)*u/w,(a.y-b.y)*v/w,(c.x-a.x)*u/h,(a.y-c.y)*v/h,(a.x-m.x)*u,(M.y-a.y)*v)
 g.drawImage(canvas,0,0)
 overlay=L.imageOverlay(out.toDataURL(),[m,M].map(p=>L.CRS.EPSG3857.unproject(p)),{opacity:$('alpha').value/100,attribution:'USGS 3DEP'}).addTo(map)
 $('low').textContent=mode===2?'Dark':dist(min)
 $('high').textContent=mode===2?'Light':dist(max)
 $('ramp').style.background=mode===2?'linear-gradient(90deg,black,white)':''
 }
 window.addEventListener('displayunits',()=>{if(dem)paint()})
 $('alpha').oninput=()=>overlay?.setOpacity($('alpha').value/100)
 $('render').onchange=paint
 $('tif').onclick=()=>{
 const a=document.createElement('a')
 a.download='USGS_3DEP_'+$('resolution').value+'m_EPSG'+dem.epsg+'.tif'
 a.href=URL.createObjectURL(new Blob([encodeDEM(dem)],{type:'image/tiff'}));a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),5000)
 }
 return (layer,busy)=>{
 const use=!!layer?.corridor
 if(use!==preset){
 if(use)priorResolution=$('resolution').value
 $('resolution').value=use?'10':priorResolution
 $('resolution').disabled=use
 preset=use;key=null
 }
 const next=layer?.toGeoJSON(10).geometry.coordinates[0]
 const signature=JSON.stringify(next)
 if(signature!==key||busy!==editing){ring=next;key=signature;editing=busy;reset()}
 }
}