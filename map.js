let atlas
function showMap(on){
 $('regional').hidden=true;$('regionalBtn').setAttribute('aria-pressed',false)
 $('hydrology').hidden=true;$('hydroBtn').setAttribute('aria-pressed',false)
 $('mapview').hidden=!on
 $('sections').hidden=on
 $('maps').setAttribute('aria-pressed',on)
 $('sectionsBtn').setAttribute('aria-pressed',!on)
 if(on)atlas?.invalidateSize()
}
$('maps').onclick=()=>showMap(true)
$('sectionsBtn').onclick=()=>showMap(false)
if(!window.L||!L.Draw)$('notice').textContent='Map libraries unavailable. Check your connection or use Cross sections.'
else initMap()
function initMap(){
 const home=[42.659817,-70.893661]
 const map=atlas=L.map('atlas',{maxZoom:19,minZoom:3}).fitBounds([[24.4,-125],[49.5,-66.8]])
 let scale
 function scaleBar(){
 scale?.remove();scale=L.control.scale({metric:unitName()==='m',imperial:unitName()==='ft'}).addTo(map)
 }
 scaleBar();window.addEventListener('displayunits',()=>{scaleBar();update()})
 const layers=[
 L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',maxZoom:19}),
 L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',{attribution:'Esri, Maxar, Earthstar Geographics, GIS User Community',maxZoom:19}),
 L.tileLayer('https://basemap.nationalmap.gov/arcgis/rest/services/USGSTopo/MapServer/tile/{z}/{y}/{x}',{attribution:'USGS The National Map',maxNativeZoom:16,maxZoom:19})]
 let base=layers[0].addTo(map),marker,boundary,tool,selected,timer,request
 const streams=L.layerGroup().addTo(map),highlight=L.layerGroup().addTo(map)
 const style={color:'#006052',weight:3,interactive:false,fillColor:'#48cb96',fillOpacity:.19}
 const say=s=>$('notice').textContent=s
 $('base').onchange=()=>{map.removeLayer(base);base=layers[$('base').selectedIndex].addTo(map);say('')}
 for(const layer of layers)layer.on('tileerror',()=>{if(layer===base)say('Some map tiles failed. Try another basemap or zoom out.')})
 const profiles=window.initProfiles?.(map)
 const terrain=initTerrain(map,d=>profiles?.terrain(d))
 let examplePending=false,drawingLine=false
 const stations=L.layerGroup().addTo(map)
 let queryId=0,previousRing
 $('gages').onclick=async()=>{
 const id=++queryId,sites=$('sites')
 stations.clearLayers();sites.textContent='Finding stream sites…'
 try{
 // HydroGeoFetch get_nwis bounding-box workflow, using the USGS Water Data API.
 const bbox=boundary.getBounds().toBBoxString().split(',').map(x=>Number(x).toFixed(7)).join(',')
 const ring=boundary.toGeoJSON(10).geometry.coordinates[0]
 const params=new URLSearchParams({bbox,f:'json',site_type_code:'ST',limit:100})
 const data=await (await fetch('https://api.waterdata.usgs.gov/ogcapi/v0/collections/monitoring-locations/items?'+params,{signal:AbortSignal.timeout(15000)})).json()
 if(id!==queryId)return
 sites.textContent='Stream monitoring sites in boundary'
 let n=0
 for(const f of data.features){
 const [x,y]=f.geometry.coordinates,p=f.properties
 if(!inside(x,y,ring)||!/^USGS-[0-9]+$/.test(p.id))continue
 const link=document.createElement('a')
 link.href='https://waterdata.usgs.gov/monitoring-location/'+p.id+'/'
 link.target='_blank';link.rel='noopener';link.textContent=p.id
 link.title=p.monitoring_location_name;sites.append(' ',link);n++
 L.circleMarker([y,x],{color:'white',fillColor:'#803995',fillOpacity:1,radius:7}).bindTooltip(p.id).addTo(stations)
 }
 if(!n)sites.textContent='No stream sites in returned records.'
 if(data.features.length>=100)sites.append(' First 100 records only.')
 }catch{if(id===queryId)sites.textContent='USGS station search unavailable. Please retry.'}
 }
 floodHazards(map)
 gageLayer(map,$('activeGages'),$('gageStatus'))
 const routeMsg=t=>$('routeStatus').textContent=t
 let tracing=false,origin,firstPin,job,history=[]
 const endpoints=L.layerGroup().addTo(map)
 const hint=L.DomUtil.create('div','pickHint',map.getContainer())
 hint.hidden=true
 function promptPoint(msg){
  hint.textContent=msg||(map.getZoom()<13?'Zoom in to level 13 to see streams':origin?'2 · Click downstream near a blue line':'1 · Click upstream near a blue line')
  routeMsg(hint.textContent)
 }
 function pin(p,num){
  const label=num===1?'Upstream':'Downstream'
  return L.marker([p[1],p[0]],{interactive:false,keyboard:false,zIndexOffset:1200,
   icon:L.divIcon({className:'reachPin',html:String(num),iconSize:[24,24],iconAnchor:[12,12]})})
   .bindTooltip(label,{permanent:true,direction:'top',offset:[0,-12]})
 }
 const guides=L.layerGroup().addTo(map)
 function cancelEstimate(){job?.abort();job=null}
 function showMethod(){
  const fixed=$('boundMode').value==='fixed'
  $('fixedPanel').hidden=!fixed;$('methodNote').hidden=fixed
  $('makeBuffer').textContent=fixed?'Buffer reach':'Estimate boundary'
 }
 $('boundMode').onchange=()=>{cancelEstimate();showMethod();update();routeMsg('Apply the selected method to update the boundary.')}
 async function estimate(){
  if(!selected||tool)return
  if(boundary&&!confirm('Replace this study boundary with a terrain-based estimate?'))return routeMsg('Previous boundary retained. Check alignment with the selected reach.')
  cancelEstimate()
  const ctrl=job=new AbortController()
  routeMsg('Sampling USGS terrain along both banks…');update()
  try{
   const result=await valleyBoundary(selected,ctrl.signal)
   if(ctrl.signal.aborted)return
   job=null
   const poly=L.polygon(result.ring.slice(0,-1).map(([x,y])=>[y,x]),style)
   replace(poly)
   const widths=result.sections.flatMap(o=>[o.left,o.right])
   const fmt=v=>Math.round(v*(unitName()==='ft'?1/.3048:1))
   for(const o of result.sections){
    const line=L.polyline([o.a,o.b].map(([x,y])=>[y,x]),{weight:o.limited?2:1,opacity:o.limited?.78:.42,color:o.limited?'#a33758':'#18574c',interactive:false})
    guides.addLayer(line)
   }
   map.fitBounds(poly.getBounds(),{padding:[25,25],maxZoom:17})
   routeMsg('Suggested width per bank '+fmt(Math.min(...widths))+'–'+fmt(Math.max(...widths))+' '+unitName()+
    ' across '+result.sections.length+' sections (~'+result.step+' m terrain). '+
    (result.capped?result.capped+' sections in rose reached a sampling or data limit. Check for omitted low ground. ':'')+
    'Review and edit before getting terrain. This is not a flood boundary.')
  }catch(e){
   if(!ctrl.signal.aborted)routeMsg((e.message?.startsWith('Use a reach')?e.message:'Could not estimate the valley from USGS terrain.')+' Try a shorter reach, fixed width or a drawn boundary.')
  }finally{if(job===ctrl){job=null;update()}}
 }
 function auto(){if($('boundMode').value==='auto')estimate();else routeMsg('Check the orange line, then choose Buffer reach.')}

 function endTrace(){
  hint.hidden=true;map.getContainer().classList.remove('pickingReach')
  $('trace').setAttribute('aria-pressed','false')
  history=[];tracing=false;origin=null;firstPin?.remove();firstPin=null;$('trace').textContent='Pick two points'
 }
 function resetLocation(){
  if((boundary||selected)&&!confirm('Clear the current reach and boundary to move to another location? Export first to save your work.'))return false
  stop();choose(null);guides.clearLayers();marker?.remove();boundary?.remove();boundary=null;update();refresh();say('');routeMsg('Click upstream then downstream, or draw a centerline.')
  return true
 }
 $('usa').onclick=()=>{if(resetLocation())map.fitBounds([[24.4,-125],[49.5,-66.8]])}
 $('sketch').onclick=()=>$('drawLine').click()
 $('trace').onclick=()=>{
  if(tracing){endTrace();routeMsg('Trace cancelled.');return}
  stop()
  if(!$('streams').checked){$('streams').checked=true;refresh()}
  examplePending=false;tracing=true;$('trace').textContent='Cancel trace'
  $('trace').setAttribute('aria-pressed','true')
  map.getContainer().classList.add('pickingReach')
  hint.hidden=false;promptPoint()
  if(map.getZoom()<13&&map.getZoom()>=9)map.setZoom(13)
  if(map.getContainer().getBoundingClientRect().top>innerHeight*.7)map.getContainer().scrollIntoView({block:'center'})
 }
 map.on('click',e=>{
  if(tracing)pick(null,e)
 })
 document.addEventListener('keydown',e=>{if(tracing&&e.key==='Escape')$('trace').click()})
 function nearest(f,latlng){
  const p=map.latLngToLayerPoint(latlng)
  let best=null,distance=22
  function visit(l){
   if(l.eachLayer)return l.eachLayer(visit)
   if(f&&l.feature!==f)return
   const q=l.closestLayerPoint?.(p)
   if(q&&q.distance<=distance){
    const ll=map.layerPointToLatLng(q)
    best={feature:l.feature,point:[ll.lng,ll.lat]};distance=q.distance
   }
  }
  streams.eachLayer(visit)
  return best
 }
 function pick(f,e){
  if(tool)return
  if(!tracing){$('trace').click();examplePending=false}
  if(!tracing)return
  if(map.getZoom()<13)return promptPoint()
  const hit=nearest(f,e.latlng)
  if(!hit)return promptPoint(!streams.getLayers().length?$('flow').textContent:'Move closer to a blue stream to place point '+(origin?2:1)+'.')
  f=hit.feature
  if(!origin){origin=hit;firstPin=pin(hit.point,1).addTo(map);promptPoint();return}
  const lines=[...new Set([...history,...features.filter(g=>g!==selected),origin.feature,f])]
  const path=traceReach(lines,origin,hit)
  if(!path)return promptPoint('No connected route. Try another downstream point or cancel and draw the reach.')
  endTrace()
  choose({type:'Feature',properties:{NAME:'Traced reach'},geometry:{type:'LineString',coordinates:path}})
  pin(path[0],1).addTo(endpoints);pin(path.at(-1),2).addTo(endpoints)
  refresh();auto()
 }
 let widthM=60.96
 function showWidth(){$('bufferUnit').textContent=unitName();$('bufferWidth').value=+(widthM/(unitName()==='ft'?.3048:1)).toFixed(2)}
 showWidth();window.addEventListener('displayunits',showWidth)
 $('bufferWidth').oninput=()=>{widthM=+$('bufferWidth').value*(unitName()==='ft'?.3048:1)}
 $('makeBuffer').onclick=()=>{
  if($('boundMode').value==='auto')return estimate()
  if(!selected||!Number.isFinite(widthM)||widthM<1||widthM>5000)return routeMsg('Use a width from 1 to 5,000 m (3.29 to 16,404 ft).')
  if(!window.turf)return routeMsg('Buffer tool unavailable. Reload or draw a polygon.')
  try{
   const shape=turf.buffer(selected,widthM,{units:'meters',steps:8})
   if(shape?.geometry.type!=='Polygon')return routeMsg('Choose one connected line or draw a single reach.')
   const outer=shape.geometry.coordinates[0]
   if(outer.length>10000)return routeMsg('Too many vertices. Select a shorter reach.')
   if(boundary&&!confirm('Replace the study boundary with this corridor?'))return
   const poly=L.polygon(outer.slice(0,-1).map(([x,y])=>[y,x]),style)
   replace(poly);map.fitBounds(poly.getBounds(),{padding:[20,20]})
   routeMsg('Corridor created including enclosed areas. Select Get terrain or export GeoJSON.')
  }catch{routeMsg('Cannot buffer this reach. Try a shorter continuous line.')}
 }
 $('home').onclick=()=>{
 if(boundary&&!confirm('Replace the current boundary with the Ipswich example?'))return
 marker?.remove();stop();choose(null);map.setView(home,16)
 replace(L.polygon([[42.6613,-70.8975],[42.6616,-70.8925],[42.6602,-70.8898],[42.6582,-70.8908],[42.6579,-70.8965]],style))
 routeMsg('Ipswich gage example. Select Get terrain to continue.');boundary.example=true;update();examplePending=true;map.fitBounds(boundary.getBounds(),{padding:[28,28]})
 }
 $('corridor').onclick=async()=>{
 if(boundary&&!confirm('Replace the current study area with the US 1 to County Street corridor?'))return
 const prior=boundary
 $('corridor').disabled=true
 try{
 const r=await fetch('ipswich-corridor.geojson')
 if(!r.ok)throw Error()
 const [area,channel]=(await r.json()).features
 if(prior!==boundary||tool)return
 stop();choose(null)
 const polygon=L.geoJSON(area).getLayers()[0]
 polygon.corridor=true
 replace(polygon);choose(channel);routeMsg('Saved Ipswich example boundary. Estimate boundary to compare a terrain-based alternative.')
 map.fitBounds(polygon.getBounds(),{padding:[24,24]});refresh()
 }catch{say('Could not load the corridor. Please retry.')}
 finally{$('corridor').disabled=false}
 }
 $('search').onsubmit=async e=>{
 e.preventDefault()
 const q=$('where').value.trim()
 let point=q.split(/[,\s]+/).map(Number)
 $('find').disabled=true
 try{
 const code=q.match(/^(?:USGS[- ]?)?(\d{8,15})$/i)
 let name
 if(code){
 const site=await usgsQuery('monitoring-locations/items/USGS-'+code[1],{},AbortSignal.timeout(12000))
 point=site.geometry.coordinates.slice(0,2).reverse();name=site.properties.monitoring_location_name
 }else if(!/^[\d.,+\s-]+$/.test(q)){
 const url='https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=us&viewbox=-125,50,-66,24&bounded=1&limit=1&q='+encodeURIComponent(q)
 const [result]=await (await fetch(url,{signal:AbortSignal.timeout(12000)})).json()
 if(!result)return say('No match. Try a more specific address.')
 point=[+result.lat,+result.lon]
 }
 if(point.length!==2||!point.every(Number.isFinite)||Math.abs(point[0])>85||Math.abs(point[1])>180)return say('Use latitude, longitude in decimal degrees.')
 if(point[0]<24||point[0]>50||point[1]<-125||point[1]>-66)return say('Search within the lower 48 states.')
 if(!resetLocation())return
 if(!code)marker=L.marker(point).addTo(map)
 else marker=L.circleMarker(point,{radius:18,fill:false,interactive:false,color:'#805324'}).addTo(map)
 map.setView(point,15);say(name?'USGS '+code[1]+' · '+name+' · See blue-and-white quartered circle for recent reporting.':'')
 }catch{say('Search failed. Check the location or USGS number. Enter latitude, longitude instead.')}
 finally{setTimeout(()=>$('find').disabled=false,1100)}
 }
 function update(){
 $('makeBuffer').disabled=!!job||!selected||!!tool||!!boundary?.editing?.enabled()
 $('ipswichRef').hidden=!boundary?.corridor&&!boundary?.example
 const signature=JSON.stringify(boundary?.getLatLngs())
 if(previousRing!==signature){queryId++;stations.clearLayers();$('sites').textContent='';previousRing=signature}
 $('gages').disabled=!boundary||!!tool||!!boundary?.editing?.enabled()
 $('corridorInfo').hidden=!boundary?.corridor
 terrain(boundary,!!tool&&!drawingLine||!!boundary?.editing?.enabled())
 for(const id of ['clear','edit'])$(id).disabled=!boundary
 $('exportGeo').disabled=!boundary&&!selected||!!tool
 if(boundary?.corridor)$('edit').disabled=true
 let area=boundary?L.GeometryUtil.geodesicArea(boundary.getLatLngs()[0]):0
 $('readout').textContent=boundary?(unitName()==='m'?(area/10000).toFixed(3)+' ha (approx.)':(area/4046.85642).toFixed(3)+' acres (approx.)'):'No boundary yet'
 }
 function stop(){
 cancelEstimate();endTrace()
 tool?.disable();tool=null
 boundary?.editing.disable()
 $('edit').textContent='Edit'
 $('help').textContent='Click upstream then downstream on the blue network. Check the orange route before using the boundary.'
 update()
 }
 function replace(layer){
 guides.clearLayers()
 examplePending=false
 stop();boundary?.remove()
 layer.options.interactive=false;boundary=layer.setStyle(style).addTo(map)
 boundary.on('edit',()=>{guides.clearLayers();update()});update();say('')
 }
 map.on('draw:created',e=>{
 if(e.layerType!=='polyline'){replace(e.layer);routeMsg('Drawn boundary ready. Select Get terrain.');return}
 const f=e.layer.toGeoJSON(9);f.properties.NAME='Drawn centerline'
 stop();choose(f);refresh();auto()
 })
 if($('drawLine'))$('drawLine').onclick=()=>{
 stop();drawingLine=true;examplePending=false
 tool=new L.Draw.Polyline(map,{shapeOptions:{color:'#ee690d',weight:4},allowIntersection:false})
 tool.enable();update()
 $('help').textContent='Click along the channel. Click the last point again to finish, or Esc to cancel.'
 }
 map.on('draw:drawstop',()=>{tool=null;if(drawingLine){drawingLine=false;update();$('help').textContent='Click upstream then downstream, or draw a centerline.';return}update();$('help').textContent='Use Edit to drag the boundary vertices.'})
 function start(kind){
 stop()
 tool=new L.Draw[kind](map,{shapeOptions:style,allowIntersection:false})
 tool.enable();update()
 $('help').textContent=kind==='Rectangle'?'Drag between opposite corners. Esc cancels.':'Click vertices and close on the first point. Esc cancels.'
 }
 $('box').onclick=()=>start('Rectangle')
 $('polygon').onclick=()=>start('Polygon')
 $('edit').onclick=()=>{
 if(boundary.editing.enabled())return stop()
 stop();boundary.editing.enable();update();$('edit').textContent='Done'
 $('help').textContent='Drag handles to reshape the boundary. Choose Done when finished.'
 }
 $('clear').onclick=()=>{stop();guides.clearLayers();boundary.remove();boundary=null;update();routeMsg('Boundary cleared.')}
 $('geo').onchange=async e=>{
 const f=e.target.files[0];if(!f)return
 try{
 if(f.size>2000000)throw Error()
 const obj=JSON.parse(await f.text())
 const items=obj.type==='FeatureCollection'?obj.features:[obj]
 const shapes=items.map(i=>i.geometry||i)
 const poly=shapes.filter(i=>i.type==='Polygon'),line=shapes.find(i=>/^(Multi)?LineString$/.test(i.type))
 if(poly.length>1||(!poly.length&&!line)||shapes.length!==poly.length+Number(!!line))throw Error()
 for(const g of shapes){
 const paths=g.type==='LineString'?[g.coordinates]:g.coordinates
 if(!paths.length||g.type==='Polygon'&&paths.length!==1)throw Error()
 for(const p of paths){
 if(p.length<2||p.length>10000||p.some(v=>!Array.isArray(v)||v.length!==2||!v.every(Number.isFinite)||Math.abs(v[0])>180||Math.abs(v[1])>85))throw Error()
 if(g.type==='Polygon'&&(p.length<4||String(p[0])!==String(p.at(-1))||!L.GeometryUtil.geodesicArea(p.map(([x,y])=>L.latLng(y,x)))))throw Error()
 }}
 const layer=g=>L.geoJSON(g).getLayers()[0]
 if(poly.length)replace(layer(poly[0]))
 if(line)choose({type:'Feature',properties:{GNIS_NAME:'Imported reach'},geometry:line})
 refresh();map.fitBounds(layer(poly[0]||line).getBounds(),{maxZoom:17});say('');routeMsg(poly.length?'Imported boundary ready.':'Imported reach ready. Estimate or draw a boundary.')
 }catch{say('Use WGS84 GeoJSON with one simple closed polygon without holes and/or one reach. Limit 2 MB.')}
 e.target.value=''
 }
 function label(f){const p=f.properties;return (p.NAME||p.GNIS_NAME||p.gnis_name||'Unnamed flowline')+' '+(p.OBJECTID||p.objectid||'')}
 function choose(f){
 if(tool)return
 cancelEstimate();endTrace();endpoints.clearLayers();examplePending=false;selected=f;profiles?.reach(f);highlight.clearLayers()
 if(f)L.geoJSON(f,{style:{weight:6,color:'#ee690d'},interactive:false}).addTo(highlight)
 $('selected').textContent=f?label(f):''
 $('choices').value=String(features.indexOf(f))
 update()
 }
 let features=[]
 $('choices').onchange=()=>{choose(features[+$('choices').value]);if(selected)auto()}
 function refresh(){
 if(tracing&&!$('streams').checked){endTrace();routeMsg('Stream network hidden.')}
 if(tracing)promptPoint()
 if(tracing&&origin){
  history.push(...features.filter(f=>f!==selected))
  if(!$('streams').checked||history.length>4000){endTrace();routeMsg('Trace stopped. Show streams and select a shorter reach.')}
 }
 clearTimeout(timer);request?.abort();streams.clearLayers()
 features=selected?[selected]:[]
 $('choices').replaceChildren(new Option('None','-1'))
 if(selected)$('choices').add(new Option(label(selected),'0',true,true))
 if(!$('streams').checked){$('flow').textContent='Network hidden';return}
 if(map.getZoom()<13){$('flow').textContent='Zoom to level 13 or closer for reaches.';return}
 $('flow').textContent='Loading flowlines…'
 timer=setTimeout(async()=>{
 const ctrl=request=new AbortController()
 try{
 const params=new URLSearchParams({f:'geojson',geometry:map.getBounds().toBBoxString(),geometryType:'esriGeometryEnvelope',inSR:4326,outSR:4326,spatialRel:'esriSpatialRelIntersects',outFields:'*',returnGeometry:true,resultRecordCount:400})
 const sources=['https://services.arcgis.com/P3ePLMYs2RVChkJx/arcgis/rest/services/USA_Detailed_Streams/FeatureServer/0','https://hydro.nationalmap.gov/arcgis/rest/services/nhd/MapServer/6']
 let data,source
 for(const url of sources){
 try{
 const res=await fetch(url+'/query?'+params,{signal:AbortSignal.any([ctrl.signal,AbortSignal.timeout(9000)])})
 data=await res.json()
 if(Array.isArray(data.features)){source=url===sources[0]?'USGS NHD / Esri':'USGS NHD';break}
 }catch{if(ctrl.signal.aborted)return}
 }
 if(!source)throw Error()
 if(ctrl.signal.aborted)return
 for(const f of data.features){
 if(!['LineString','MultiLineString'].includes(f.geometry?.type))continue
 const idx=features.push(f)-1
 $('choices').add(new Option(label(f),String(idx)))
 L.geoJSON(f,{style:{weight:4,color:'#1274d3',bubblingMouseEvents:false},onEachFeature:(_,l)=>l.on('click',e=>pick(f,e))}).addTo(streams)
 }
 if(examplePending&&!tool){
 const match=features.find(f=>f?.properties?.OBJECTID===2015332&&f.properties.NAME==='Ipswich River')
 if(match)choose(match)
 }
 highlight.eachLayer(l=>l.bringToFront())
 $('flow').textContent=data.features.length?data.features.length+' flowlines · '+source+(data.features.length>=400?' (zoom in for more)':''):'No U.S. flowlines here.'
 }catch{if(!ctrl.signal.aborted)$('flow').textContent='USGS unavailable. Pan to retry or import a reach.'}
 },450)
 }
 update()
 map.on('moveend',refresh);$('streams').onchange=refresh;refresh()
 $('exportGeo').onclick=()=>{
 const list=[]
 if(boundary)list.push(boundary.toGeoJSON(9))
 if(selected)list.push(selected)
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([JSON.stringify({type:'FeatureCollection',features:list})],{type:'application/geo+json'}))
 a.download='study-area.geojson';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
 }
}