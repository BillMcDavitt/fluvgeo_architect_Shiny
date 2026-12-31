// USGS activity is an observation test, never inferred from the site's name.
function recentGages(features,now=Date.now()){
 const byId=new Map()
 for(const {properties:p,geometry:g} of features){
  const t=Date.parse(p.time),id=p.monitoring_location_id
  if(!/^USGS-\d+$/.test(id)||g?.type!=='Point'||!['00060','00065'].includes(p.parameter_code)||
    !Number.isFinite(t)||t>now||now-t>48*3600000||p.value==null||!String(p.value).trim()||!Number.isFinite(+p.value))continue
  if(!byId.has(id)||t>byId.get(id).time)byId.set(id,{time:t,point:g.coordinates,p})
 }
 return byId
}
const usgsRoot='https://api.waterdata.usgs.gov/ogcapi/v0/collections/'
async function usgsQuery(path,params,signal){
 const response=await fetch(usgsRoot+path+'?'+new URLSearchParams({f:'json',...params}),{signal})
 if(!response.ok)throw Error('USGS '+response.status)
 return response.json()
}
function gageLayer(map,enabled,status){
 const layer=L.layerGroup().addTo(map)
 const key=L.control({position:'topright'})
 let legend
 key.onAdd=()=>{
  legend=L.DomUtil.create('div')
  legend.style.cssText='background:white;color:#0223aa;padding:5px 9px;border-radius:6px;box-shadow:0 1px 6px #102d3755;font:bold 13px Arial;pointer-events:none'
  legend.innerHTML='<span class="gageKey" aria-hidden="true"></span> Active USGS gage'
  return legend
 }
 key.addTo(map)
 let timer,controller
 async function load(ctrl){
  const b=map.getBounds(),bbox=[Math.max(-125,b.getWest()),Math.max(24,b.getSouth()),Math.min(-66,b.getEast()),Math.min(50,b.getNorth())]
  if(bbox[0]>=bbox[2]||bbox[1]>=bbox[3]){status.textContent='Outside the lower 48 map extent.';return}
  try{
   const signal=AbortSignal.any([ctrl.signal,AbortSignal.timeout(20000)])
   const data=await usgsQuery('latest-continuous/items',{bbox:bbox.join(','),parameter_code:'00060,00065',limit:1000},signal)
   const recent=recentGages(data.features),ids=[...recent.keys()],details=[]
   for(let i=0;i<ids.length;i+=80){
    const sites=await usgsQuery('monitoring-locations/items',{id:ids.slice(i,i+80).join(','),limit:100},signal)
    details.push(...sites.features)
   }
   if(ctrl.signal.aborted)return
   for(const {properties:s} of details){
    if(s.site_type_code!=='ST'||!recent.has(s.id))continue
    const {time,point:[x,y],p}=recent.get(s.id)
    const label='Active USGS gage '+s.monitoring_location_number
    const icon=L.divIcon({className:'gagePin',html:'<span class="gageKey" aria-hidden="true"></span>',iconSize:[30,30],iconAnchor:[15,15]})
    const el=document.createElement('div'),link=document.createElement('a')
    link.href='https://waterdata.usgs.gov/monitoring-location/'+s.id+'/'
    link.target='_blank';link.rel='noopener';link.textContent=label+' ↗'
    el.append(link,document.createElement('br'),s.monitoring_location_name,document.createElement('br'),
     (p.parameter_code==='00060'?'Discharge ':'Gage height ')+p.value+' '+p.unit_of_measure+' · '+(p.approval_status||'status unknown'),
     document.createElement('br'),new Date(time).toLocaleString())
    L.marker([y,x],{icon,title:label,alt:label,zIndexOffset:800}).bindPopup(el)
     .bindTooltip(label,{permanent:map.getZoom()>=13,direction:'top',offset:[0,-10],className:'gageTag'}).addTo(layer)
   }
   status.textContent=layer.getLayers().length+' recently reporting streamgages in view.'+
    (data.features.length>=1000||data.links?.some(l=>l.rel==='next')?' Partial results. Zoom in.':'')
  }catch{if(!ctrl.signal.aborted)status.textContent='Live USGS data unavailable. Pan or toggle to retry.'}
 }
 function refresh(){
  legend.hidden=!enabled.checked||map.getZoom()<9
  clearTimeout(timer);controller?.abort();layer.clearLayers()
  if(!enabled.checked){status.textContent='';return}
  if(map.getZoom()<9){status.textContent='Zoom in to level 9 to see active gages.';return}
  status.textContent='Checking recent USGS readings…'
  const ctrl=controller=new AbortController()
  timer=setTimeout(()=>load(ctrl),650)
 }
 enabled.onchange=refresh;map.on('moveend',refresh);refresh()
}
// Shortest connected path between two clicks, split at projected points.
// Only shared vertices join lines. Never bridge a gap or jump to a nearby tributary.
function traceReach(features,start,end){
 const graph=new Map(),scale=Math.cos(start.point[1]*Math.PI/180)
 const key=p=>p.slice(0,2).map(v=>v.toFixed(6)).join(',')
 const dist=(a,b)=>Math.hypot((a[0]-b[0])*scale,a[1]-b[1])
 function edge(a,b){
  const k=key(a),l=key(b)
  if(!graph.has(k))graph.set(k,{p:a,next:[]})
  graph.get(k).next.push([l,dist(a,b)])
 }
 const parts=f=>f.geometry.type==='LineString'?[f.geometry.coordinates]:f.geometry.coordinates
 function snap({feature,point}){
  let best=Infinity,hit
  for(const line of parts(feature))for(let i=1;i<line.length;i++){
   const a=line[i-1],b=line[i],dx=b[0]-a[0],dy=b[1]-a[1]
   const t=Math.max(0,Math.min(1,((point[0]-a[0])*dx*scale**2+(point[1]-a[1])*dy)/((dx*scale)**2+dy**2||1)))
   const p=[a[0]+t*dx,a[1]+t*dy],d=dist(p,point)
   if(d<best){best=d;hit={line,i,t,p}}
  }
  return hit
 }
 const first=snap(start),last=snap(end)
 for(const f of features)for(const line of parts(f))for(let i=1;i<line.length;i++){
  const seq=[line[i-1],...[first,last].filter(h=>h.line===line&&h.i===i).sort((a,b)=>a.t-b.t).map(h=>h.p),line[i]]
  for(let j=1;j<seq.length;j++){edge(seq[j-1],seq[j]);edge(seq[j],seq[j-1])}
 }
 const from=key(first.p),to=key(last.p),cost=new Map([[from,0]]),prev=new Map(),open=new Set([from])
 while(open.size){
  let u
  for(const v of open)if(u===undefined||cost.get(v)<cost.get(u))u=v
  if(u===to)break
  open.delete(u)
  for(const [v,w] of graph.get(u).next){
   const d=cost.get(u)+w
   if(d<(cost.get(v)??Infinity)){cost.set(v,d);prev.set(v,u);open.add(v)}
  }
 }
 if(!prev.has(to))return null
 const path=[]
 for(let v=to;v;v=prev.get(v))path.push(graph.get(v).p.slice(0,2))
 return path.reverse()
}
