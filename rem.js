// Coordinates in local metres. Nearest sampled station via a balanced 2D tree.
function relativeGrid(d,line){
 const {w,h,dx,dy}=d,geo=d.epsg===4269
 const sx=geo?dx*111320*Math.cos(d.midY*Math.PI/180):dx,sy=geo?dy*111130:dy
 const fit=fitTrend(line),seeds=[],z=new Float32Array(w*h).fill(ND)
 const points=line.map(p=>{
  const [x,y]=d.tr.forward(p.ll.slice()),u=(x-d.left)/dx,v=(d.top-y)/dy
  if(u>=0&&u<w&&v>=0&&v<h)seeds.push(Math.floor(v)*w+Math.floor(u))
  return [u*sx,v*sy,fit.at(p.s)]
 })
 function tree(a,k=0){
  if(!a.length)return null
  a.sort((p,q)=>p[k]-q[k])
  const m=a.length>>1
  return {p:a[m],k,l:tree(a.slice(0,m),1-k),r:tree(a.slice(m+1),1-k)}
 }
 const root=tree(points)
 let best,base,count=0
 function visit(t,x,y){
  if(!t)return
  const a=x-t.p[0],b=y-t.p[1],r=a*a+b*b,c=t.k?b:a
  if(r<best){best=r;base=t.p[2]}
  visit(c<0?t.l:t.r,x,y)
  if(c*c<=best)visit(c<0?t.r:t.l,x,y)
 }
 for(let i=0;i<z.length;i++)if(d.z[i]!==ND){
  best=Infinity;visit(root,(i%w+.5)*sx,(Math.floor(i/w)+.5)*sy)
  z[i]=d.z[i]-base;count++
 }
 return {w,h,z,sx,sy,seeds,count}
}
function floodGrid(g,level){
 const {w,z,seeds}=g,wet=new Uint8Array(z.length),queue=new Int32Array(z.length)
 let n=0,low=0
 for(let i=0;i<z.length;i++)if(z[i]!==ND&&z[i]<=level){wet[i]=1;low++}
 function add(i){if(wet[i]===1){wet[i]=2;queue[n++]=i}}
 seeds.forEach(add)
 for(let j=0;j<n;j++){
  const i=queue[j]
  if(i%w)add(i-1)
  if(i%w<w-1)add(i+1)
  add(i-w);add(i+w)
 }
 return {wet,n,low}
}
// Sweep observed levels upward. A cell first connects at the lowest stage
// with a complete four-neighbor path to a wet river sample. Every higher
// observation then counts, regardless of its position in the time series.
function floodHours(g,offsets){
 const {w,z,seeds}=g,sorted=offsets.slice().sort((a,b)=>a-b)
 const hours=new Float32Array(z.length),queue=new Int32Array(z.length)
 const next=new Int32Array(z.length),head=new Int32Array(sorted.length).fill(-1)
 for(let i=0;i<z.length;i++){
  if(z[i]===ND){hours[i]=ND;continue}
  let a=0,b=sorted.length
  while(a<b){
   const mid=(a+b)>>1
   if(sorted[mid]<z[i])a=mid+1
   else b=mid
  }
  if(a<sorted.length){next[i]=head[a];head[a]=i}
 }
 let end=0,start=0,level,total
 function add(i){
  if(hours[i]===0&&z[i]<=level){hours[i]=total;queue[end++]=i}
 }
 for(let j=0;j<sorted.length;j++){
  if(j&&sorted[j]===sorted[j-1])continue
  level=sorted[j];total=(sorted.length-j)/4
  for(const i of seeds)add(i)
  for(let i=head[j];i>=0;i=next[i]){
   if((i%w&&hours[i-1]>0)||(i%w<w-1&&hours[i+1]>0)||hours[i-w]>0||hours[i+w]>0)add(i)
  }
  while(start<end){
   const i=queue[start++]
   if(i%w)add(i-1)
   if(i%w<w-1)add(i+1)
   add(i-w);add(i+w)
  }
 }
 return hours
}
function floodDepth(g,wet,level){
 return g.z.map((z,i)=>z===ND?ND:wet[i]===2?Math.max(0,level-z):0)
}
function remStation(line){
 const fit=fitTrend(line)
 let best=null
 for(const {ll:[x,y],s} of line){
  const distance=Math.hypot((x+70.893661)*81900,(y-42.659817)*111120)
  if(distance<=100&&(!best||distance<best.distance))best={distance,base:fit.at(s)}
 }
 return best
}
function remRating(base,zero,offset,rating){
 const stage=+((base+offset)/.3048-zero).toFixed(9)
 return {stage,q:interpolate(rating,stage)}
}
function ipswichLatest(data,now=Date.now()){
 const out={stage:null,flow:null}
 for(const {properties:p} of data.features){
  if(p?.monitoring_location_id!=='USGS-01102000'||p.statistic_id!=='00011')continue
  const key=p.parameter_code==='00065'&&p.unit_of_measure==='ft'?'stage':
   p.parameter_code==='00060'&&p.unit_of_measure==='ft^3/s'?'flow':null
  const time=Date.parse(p.time),value=Number(p.value)
  if(!key||!Number.isFinite(time)||time>now+300000||time<=out[key]?.time)continue
  if(!String(p.value??'').trim()||!Number.isFinite(value)||value<=-9999)continue
  const status=[p.approval_status||'Status unknown',p.qualifier].filter(Boolean).join(' · ')
  out[key]={time,value,status}
 }
 return out
}
function recentReading(r,now=Date.now()){return !!r&&now-r.time<=7200000}
function nextFloodFrame(i,step,peak,last){
 return Math.min(i+step,i<peak?peak:last)
}
// The fixed terrain and uniform offset make connected sets nested by stage.
// A cell wet for k samples connects at the kth highest observed stage.
function januaryLookup(records){
 const heights=records.map(r=>r[1]),descending=heights.slice().sort((a,b)=>b-a)
 const lookup=[{frequency:0,activation:0,spells:0}]
 for(let k=1;k<=descending.length;k++){
  const activation=descending[k-1]
  if(activation===descending[k])continue
  let spells=0,wet=false
  for(const h of heights){
   if(h>=activation&&!wet)spells++
   wet=h>=activation
  }
  lookup[k]={frequency:k*100/records.length,activation,spells}
 }
 return lookup
}
function januaryRaster(hours,lookup,key){
 return hours.map(h=>h===ND?ND:lookup[h*4][key])
}
function connectionClasses(g,wet){
 return g.z.map((z,i)=>z===ND?ND:wet[i])
}
function initREM(){
 const canvas=$('remMap'),ctx=canvas.getContext('2d'),slider=$('remLevel')
 const palettes=[
 ['#f9fff1','#6af9da','#19b8bb','#185783','#21234d','#0b1022','#080f18'],
 ['#fff9c9','#ffb349','#fc5267','#a62f75','#502065','#1c1846','#0a0e24'],
 ['#174563','#39899c','#77b8ae','#bdcd93','#f2d9a5','#b78d68','#fff8ed']]
 const stops=[-.5,0,.25,.6,1.3,3,6]
 let d,g,base,level=0.3048,frame
 const link=$('linkGage'),kind=$('linkKind'),input=$('linkInput'),obs=$('linkObs')
 const {rating,stage:records}=ipswichRecords
 // For repeated discharge at the lower limit choose the lowest tabulated stage.
 const inverse=rating.map(([h,q])=>[q,h])
 const peak=records.reduce((i,r,j)=>r[1]>records[i][1]?j:i,0)
 let station,source='',lastUnits
 const scale=()=>.3048*factor(),flowScale=()=>scale()**3
 const flowUnit=()=>unitName()==='ft'?'ft³/s':'m³/s'
 const fmt=x=>+x.toFixed(4)
 const refresh=$('liveMap'),status=$('liveStatus'),report=$('liveReport')
 let request,latest,mapped=false
 const utc=t=>new Date(t).toISOString().slice(0,16).replace('T',' ')+' UTC'
 const time=$('eventTime'),play=$('eventPlay'),plot=$('eventPlot'),last=records.length-1
 time.max=last
 const minimum=Math.min(...records.map(r=>r[1])),maximum=records[peak][1]
 let timer=null,eventIndex=null
 function pause(){
  clearInterval(timer);timer=null;play.textContent='Play flood'
 }
 function chart(){
  if(!link.checked||!g)return
  const width=plot.clientWidth
  if(!width)return
  const ratio=window.devicePixelRatio||1
  plot.width=width*ratio;plot.height=160*ratio
  const c=plot.getContext('2d')
  c.scale(ratio,ratio)
  const x=i=>42+(width-54)*i/last,y=h=>125-96*(h-minimum)/(maximum-minimum)
  c.font='12px system-ui';c.textAlign='right'
  for(let j=0;j<=3;j++){
   const h=minimum+(maximum-minimum)*j/3
   c.fillStyle='#dce9e9';c.fillRect(42,y(h),width-54,1)
   c.fillStyle='#34545c';c.fillText((h*scale()).toFixed(2),37,y(h)+4)
  }
  c.fillText(unitName(),37,14)
  c.textAlign='center'
  for(let day=1;day<=31;day+=width<430?10:5)c.fillText(day,x((day-1)*96),147)
  c.beginPath()
  records.forEach((r,i)=>c.lineTo(x(i),y(r[1])))
  c.strokeStyle='#087368';c.lineWidth=2;c.stroke()
  c.lineTo(x(last),126);c.lineTo(42,126);c.closePath();c.fillStyle='#c9efe980';c.fill()
  c.fillStyle='#925010';c.fillText('Peak',x(peak),17)
  const i=+time.value
  c.fillStyle='#d56615';c.fillRect(x(i)-1,21,2,110)
  c.beginPath();c.arc(x(i),y(records[i][1]),5,0,Math.PI*2);c.fill()
 }
 function describeFrame(){
  if(!link.checked||!g)return
  const [date,h]=records[+time.value]
  const info=date.replace('T',' ')+' UTC · '+fmt(h*scale())+' '+unitName()
  time.setAttribute('aria-valuetext',info)
  $('eventRead').textContent=isMonthly()?'Full month · peak marker at '+info:eventIndex===null?(mapped?'USGS snapshot mapped · ':'')+'Preview · '+info+' · Press play to map':info+' · '+$('remStats').textContent.split('  ·')[0]
  chart()
 }
 function showFrame(i,summary=false){
  if(!summary&&layer.value!=='extent')layer.value=animatedLayer()
  if(!link.checked||!g)return
  obs.value=i
  if($('remMode').value==='off')$('remMode').value='connected'
  apply(true,true)
 }
 function seek(i){pause();showFrame(i)}
 play.onclick=()=>{
  if(timer!==null){pause();return}
  showFrame(+time.value===last?0:+time.value)
  play.textContent='Pause'
  timer=setInterval(()=>{
   if(document.hidden||!plot.clientWidth){pause();return}
   const i=nextFloodFrame(+time.value,+$('eventStep').value,peak,last)
   showFrame(i)
   if(i===last)pause()
  },140)
 }
 $('eventStart').onclick=()=>seek(0)
 $('eventPeak').onclick=()=>seek(peak)
 time.oninput=()=>seek(+time.value)
 function pick(e){
  const r=plot.getBoundingClientRect()
  seek(Math.max(0,Math.min(last,Math.round((e.clientX-r.left-42)*last/(r.width-54)))))
 }
 plot.onpointerdown=e=>{plot.setPointerCapture(e.pointerId);pick(e)}
 plot.onpointermove=e=>{if(plot.hasPointerCapture(e.pointerId))pick(e)}
 $('eventJump').onclick=()=>{$('eventPanel').scrollIntoView({block:'end'});play.focus({preventScroll:true});chart()}
 new ResizeObserver(chart).observe(plot)
 document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()})
 $('remPanel').addEventListener('toggle',()=>{if(!$('remPanel').open)pause()})
 function detach(reset=false,advance=false){
  if(!advance)pause()
  eventIndex=null
  if(!advance)resetLayer()
  if(reset){time.value=0;hours=null;summaries={};probe=-1}
  request?.abort();request=null;refresh.disabled=false;mapped=false
  status.textContent=''
  if(reset)latest=null
  renderLive()
 }
 function renderLive(){
  report.replaceChildren()
  if(!latest)return
  for(const [name,r,mult,unit] of [['Gage height',latest.stage,scale(),unitName()],['USGS discharge',latest.flow,flowScale(),flowUnit()]]){
   const row=document.createElement('p')
   row.textContent=name+' · '+(r?fmt(r.value*mult)+' '+unit+' · '+utc(r.time)+' · '+r.status+(recentReading(r)?'':' · Over 2 hours old'):'Unavailable')
   report.append(row)
  }
  const note=document.createElement('strong')
  note.textContent=mapped?'Mapped USGS height'+(recentReading(latest.stage)?'':' · refresh needed'):'USGS readings are not applied to this map.'
  report.append(note)
 }
 refresh.onclick=async()=>{
  pause()
  const controller=new AbortController()
  request=controller;refresh.disabled=true
  status.textContent='Checking USGS…'
  const timeout=setTimeout(()=>controller.abort(),15000)
  try{
   const response=await fetch('https://api.waterdata.usgs.gov/ogcapi/v0/collections/latest-continuous/items?f=json&monitoring_location_id=USGS-01102000&limit=100',{signal:controller.signal,cache:'no-store'})
   if(!response.ok)throw Error()
   const data=ipswichLatest(await response.json())
   if(request!==controller)return
   latest=data;mapped=false
   if(!recentReading(data.stage)){
    status.textContent='Missing or delayed stage. Map unchanged.'
    renderLive();return
   }
   level=(data.stage.value+readGageZero())*.3048-station.base
   resetLayer();eventIndex=null;mapped=true;source=''
   if($('remMode').value==='off')$('remMode').value='connected'
   status.textContent='Updated '+utc(Date.now())
   units()
  }catch{
   if(request===controller)status.textContent='USGS refresh failed. Map and any earlier readings unchanged. Try again.'
  }finally{
   clearTimeout(timeout)
   if(request===controller){request=null;refresh.disabled=false}
  }
 }
 setInterval(()=>{if(latest&&link.checked)renderLive()},60000)
 function sync(){
  renderLive()
  if(!g)return
  const zero=readGageZero(),ok=station&&Number.isFinite(zero)
  link.disabled=!ok
  if(!ok)link.checked=false
  $('linkInfo').textContent=!station?'Select a centerline within 100 m of the Ipswich gage.':!ok?'Enter a finite assumed zero in Hydrology.':
   'Nearest profile sample '+dist(station.distance)+' away · fitted elevation '+dist(station.base)+' · assumed zero '+fmt(zero*scale())+' '+unitName()+' NAVD88'
  $('floodTools').hidden=$('eventJump').hidden=$('eventPanel').hidden=$('linkControls').hidden=!link.checked
  if(!link.checked)return
  const {stage,q}=remRating(station.base,zero,level,rating)
  $('linkResult').textContent='Stage '+fmt(stage*scale())+' '+unitName()+' · '+(q===null?'Outside rating — discharge unavailable':'Rating estimate '+fmt(q*flowScale())+' '+flowUnit())
  const flow=kind.value==='flow'
  $('linkUnit').textContent=flow?flowUnit():unitName()
  input.value=flow?(q===null?'':+((q*flowScale()).toPrecision(12))):+((stage*scale()).toPrecision(12))
  $('linkSource').textContent=source
  $('linkError').textContent=''
  if(lastUnits!==unitName()){
   const selected=obs.value||String(peak)
   obs.replaceChildren(...records.map(([t,h],i)=>new Option(t.replace('T',' ')+' · '+fmt(h*scale())+' '+unitName()+(i===peak?' · peak':''),i)))
   obs.value=selected;lastUnits=unitName()
  }
 }
 function apply(observed,advance=false){
  const flow=kind.value==='flow',v=input.valueAsNumber
  const h=observed?records[+obs.value][1]:flow?interpolate(inverse,+(v/flowScale()).toFixed(9)):v/scale()
  if(!Number.isFinite(h)||h<2-1e-8||h>10.7+1e-8){
   $('linkError').textContent=flow?'Enter '+(.01*flowScale()).toPrecision(6)+' to '+fmt(4700*flowScale())+' '+flowUnit():'Enter '+fmt(2*scale())+' to '+fmt(10.7*scale())+' '+unitName()
   return
  }
  if(observed&&!advance&&layer.value!=='extent'){pause();layer.value=animatedLayer();advance=true}
  detach(false,advance)
  if(observed){eventIndex=+obs.value;time.value=eventIndex}
  level=(h+readGageZero())*.3048-station.base
  source=observed?'Mapped observation · '+records[+obs.value][0].replace('T',' ')+' UTC':''
  units()
 }
 $('linkApply').onclick=()=>apply(false)
 $('linkUse').onclick=()=>apply(true)
 $('reviewZero').onclick=()=>$('toHydro').click()
 link.onchange=()=>{detach(true);source='';sync();draw()}
 kind.onchange=sync
 window.addEventListener('zerochange',()=>{detach(true);link.checked=false;source='';sync();draw()})
 function paint(){
  if(!g)return
  const colors=palettes[+$('remStyle').value].map(s=>s.match(/\w\w/g).map(x=>parseInt(x,16)))
  base=ctx.createImageData(g.w,g.h)
  for(let i=0;i<g.z.length;i++){
   const z=g.z[i]
   if(z===ND)continue
   let j=1
   while(j<6&&z>stops[j])j++
   const f=Math.max(0,Math.min(1,(z-stops[j-1])/(stops[j]-stops[j-1])))
   const light=Math.max(.38,1+1.35*(shade(d.z,i,g.w,g.sx,g.sy)-.707))
   for(let k=0;k<3;k++)base.data[4*i+k]=light*((1-f)*colors[j-1][k]+f*colors[j][k])
   base.data[4*i+3]=255
  }
  const bar=$('remKey')
  bar.style.background='linear-gradient(to right,'+palettes[+$('remStyle').value].join(',')+')'
  draw()
 }
 const layer=$('floodLayer')
 let hours,values,legend,probe=-1
 const lookup=januaryLookup(records)
 const isMonthly=()=>['activation','frequency','spells','duration'].includes(layer.value)
 const animatedLayer=()=>['activation','frequency','spells','connectivity'].includes(layer.value)?'connectivity':'depth'
 const originalMethod=$('floodMethod').textContent
 const methods={
  connectivity:'Gold cells lie at or below the modeled water level but have no path to a submerged river sample through low cells sharing edges inside the boundary. Blue cells connect. Gray cells are above the water level.',
  activation:'Lowest observed January gage height with a connected path. Cells wet at the minimum may connect at lower stages. This is a gage height, not a terrain elevation.',
  frequency:'Percent of the 2,976 January observations with a connected path. This describes one month and cannot establish annual flood probability.',
  spells:'Number of continuous wet periods in January. A wet first reading starts a period. Even one dry 15-minute reading separates periods. These are not independent flood events.'
 }
 let summaries={}
 function connectionStyle(wet,area){
  const key=layer.value
  if(key==='connectivity'){
   values=connectionClasses(g,wet)
   let isolated=0,connected=0
   for(const v of values){if(v===1)isolated++;if(v===2)connected++}
   return {title:'Channel connectivity',cuts:[1],colors:['#ffc45a','#0062ba'],labels:['1 · Isolated low','2 · Connected'],summary:area(connected)+' connected · '+area(isolated)+' isolated',file:'classes',button:'Classes'}
  }
  if(!summaries[key])summaries[key]=januaryRaster(hours,lookup,key)
  values=summaries[key]
  const common=['#e0f6f1','#9ce4d9','#49c6c3','#167ba1','#1851a1','#493099','#341553']
  if(key==='frequency'){
   let frequent=0
   for(const h of hours)if(h*4>=records.length/2)frequent++
   return {title:'January frequency (%)',cuts:[1,5,10,25,50,90],colors:common,summary:area(frequent)+' connected at least half the month',file:'percent',button:'Frequency (%)'}
  }
  if(key==='spells')return {title:'January wet periods',cuts:[1,2,3,4,6,10],colors:['#fff5c5','#ffe38a','#ffb958','#d5642d','#b23252','#7a275d','#491056'],file:'periods',button:'Periods'}
  return {title:'Lowest connected stage ('+unitName()+')',cuts:[minimum,4.25,4.75,5.25,5.75,6.25].map(Math.fround),colors:common.reverse(),file:'stage_ft',button:'Stage (ft)'}
 }
 function resetLayer(){
  layer.value='extent';values=null
  $('floodLegend').hidden=$('floodTif').hidden=true
  $('reliefLegend').hidden=false
 }
 layer.onchange=()=>{
  pause()
  if(layer.value==='extent'){draw();return}
  $('remMode').value='connected'
  showFrame(isMonthly()||layer.value==='maximum'?peak:+time.value,true)
 }
 function inspect(){
  if(probe>=0&&values[probe]!==ND&&methods[layer.value]){
   const r=lookup[hours[probe]*4]
   const state=layer.value==='connectivity'?['Above level','Isolated low ground','Connected'][values[probe]]+' · ':''
   $('floodProbe').textContent=state+(r.activation===0?'Never connected in January':
    'Lowest connected stage '+(r.activation===minimum?'≤ ':'')+fmt(r.activation*scale())+' '+unitName()+' · '+r.frequency.toFixed(2)+'% · '+hours[probe]+' h · '+r.spells+' wet period'+(r.spells===1?'':'s'))
   return
  }
  $('floodProbe').textContent=probe<0?'Select a map cell for its value.':values[probe]===ND?'Outside mapped terrain':values[probe]===0?'Dry or zero depth':isMonthly()?values[probe]+' hours inundated':dist(values[probe])+' above terrain'
 }
 canvas.onclick=e=>{
  if(!values)return
  const r=canvas.getBoundingClientRect()
  probe=Math.floor((e.clientY-r.top)*g.h/r.height)*g.w+Math.floor((e.clientX-r.left)*g.w/r.width)
  inspect()
 }
 function thematic(image,wet,area){
  const duration=layer.value==='duration'
  const special=methods[layer.value]
  if((duration||special)&&!hours)hours=floodHours(g,records.map(r=>(r[1]+readGageZero())*.3048-station.base))
  const style=special?connectionStyle(wet,area):null
  $('floodMethod').textContent=special?special+(isMonthly()?' Gray cells never connected during January.':'')+' The mapped area includes the channel.':originalMethod
  if(!special)values=duration?hours:floodDepth(g,wet,level)
  const cuts=style?.cuts||(duration?[6,24,72,168,336,720]:[.1,.25,.5,.75,1,1.5])
  const colors=style?.colors||(duration?['#fff2ac','#fed274','#fe9646','#ec543b','#bb2862','#792781','#441961']:['#d5ffff','#8de8ea','#3bcecf','#119aba','#1369b0','#273b99','#25155c'])
  const rgb=colors.map(c=>c.match(/\w\w/g).map(v=>parseInt(v,16)))
  let high=0,positive=0
  for(let i=0;i<values.length;i++){
   const v=values[i],p=i*4
   if(v===ND)continue
   if(v<=0){
    const gray=85+(image.data[p]+image.data[p+1]+image.data[p+2])/7
    image.data[p]=image.data[p+1]=image.data[p+2]=gray
   }else{
    positive++;high=Math.max(high,v)
    let k=0
    while(v>cuts[k])k++
    image.data.set(rgb[k],p)
   }
  }
  const title=style?.title||(duration?'January inundation (h)':(layer.value==='maximum'?'January maximum depth':'Flood depth')+' ('+unitName()+')')
  const labels=style?.labels||colors.map((_,i)=>(i===cuts.length?'> ':'≤ ')+ +(cuts[Math.min(i,cuts.length-1)]*(layer.value==='activation'?scale():style||duration?1:factor())).toFixed(3))
  legend={title,colors,labels}
  $('floodSummary').textContent=title+' · '+(style?.summary||(area(positive)+' · highest '+(duration?high+' h':layer.value==='activation'?+((high*scale()).toFixed(3))+' '+unitName():style?high:dist(high))))
  $('floodScale').replaceChildren(...colors.map((color,i)=>{
   const b=document.createElement('span')
   b.style.cssText='padding:5px 8px;border-radius:4px;background:'+color+';color:'+(rgb[i][0]*.3+rgb[i][1]*.59+rgb[i][2]*.11>145?'#102832':'white')
   b.textContent=labels[i];return b
  }))
  legend.file=style?.file||(duration?'hours':'m')
  $('floodTif').textContent=style?style.button+' GeoTIFF ↓':duration?'Hours GeoTIFF ↓':'Depth GeoTIFF (m) ↓'
  inspect()
 }
 $('floodTif').onclick=()=>{
  pause()
  if(!values)return
  const name=['depth','connectivity'].includes(layer.value)?layer.value+'_'+records[eventIndex][0].replace(':','')+'Z':layer.value
  save(new Blob([encodeDEM({...d,z:values})],{type:'image/tiff'}),'Ipswich_202401_'+name+'_'+legend.file+'.tif')
 }
 function draw(){
  if(!g)return
  const mode=$('remMode').value,{wet,n,low}=floodGrid(g,level)
  const image=ctx.createImageData(g.w,g.h)
  image.data.set(base.data)
  if(mode!=='off')for(let i=0;i<wet.length;i++)if(wet[i]>=(mode==='all'?1:2)){
   const a=Math.min(1,(level-g.z[i])/1.5)
   image.data[4*i]=15;image.data[4*i+1]=162-99*a;image.data[4*i+2]=255-70*a
  }
  const area=v=>(v*g.sx*g.sy/(unitName()==='ft'?4046.8564224:10000)).toFixed(3)+(unitName()==='ft'?' ac':' ha')
  if(layer.value==='extent')resetLayer()
  else{
   $('floodLegend').hidden=$('floodTif').hidden=false
   $('reliefLegend').hidden=true
   thematic(image,wet,area)
  }
  ctx.putImageData(image,0,0)
  $('remStats').textContent=(isMonthly()?'At January peak · ':'')+area(n)+' connected  ·  '+area(low-n)+' isolated  ·  '+area(low)+' total at or below level ('+(100*low/g.count).toFixed(1)+'% of mapped area)'
  describeFrame()
 }
 function label(){
  sync()
  $('remValue').textContent=+level.toFixed(4)===0?'0 '+unitName():+(level*factor()).toFixed(2)+' '+unitName()
  slider.setAttribute('aria-valuetext',$('remValue').textContent)
  $('remTicks').replaceChildren(...stops.map(s=>{const b=document.createElement('span');b.textContent=+(s*factor()).toFixed(2);return b}))
  $('remUnit').textContent=unitName()
 }
 function units(){
  slider.min=Math.min(-1,level)*factor();slider.max=Math.max(6.1,level)*factor()
  slider.step='any';slider.value=level*factor();label();draw()
 }
 slider.oninput=()=>{
  detach()
  source=''
  const step=unitName()==='ft'?.1:.05
  level=Math.round(+slider.value/step)*step/factor()
  label();cancelAnimationFrame(frame);frame=requestAnimationFrame(draw)
 }
 slider.onkeydown=e=>{
  if(!['ArrowLeft','ArrowRight','ArrowDown','ArrowUp'].includes(e.key))return
  e.preventDefault();slider.value=level*factor()+(['ArrowUp','ArrowRight'].includes(e.key)?1:-1)*(unitName()==='ft'?.1:.05);slider.oninput()
 }
 $('remStyle').onchange=paint;$('remMode').onchange=()=>{pause();resetLayer();draw()}
 window.addEventListener('displayunits',units)
 function save(blob,name){
  const link=document.createElement('a');link.download=name;link.href=URL.createObjectURL(blob);link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),5000)
 }
 $('remTif').onclick=()=>save(new Blob([encodeDEM({...d,z:g.z})],{type:'image/tiff'}),'relative_elevation_m.tif')
 $('remPNG').onclick=()=>{
  draw()
  const out=document.createElement('canvas');out.width=3840;out.height=2160
  const c=out.getContext('2d'),s=Math.min(2980/(g.w*g.sx),2040/(g.h*g.sy)),w=g.w*g.sx*s,h=g.h*g.sy*s
  c.fillStyle='#080f18';c.fillRect(0,0,3840,2160)
  c.imageSmoothingQuality='high';c.drawImage(canvas,2290-w/2,1080-h/2,w,h)
  c.fillStyle='#90e4cd';c.font='32px sans-serif';c.fillText('R I V E R   /   1 4',115,370)
  c.fillStyle='white';c.font='94px Georgia';c.fillText($('remTitle').value.trim()||'River reach',110,535,640)
  c.font='39px sans-serif';c.fillText(values?legend.title:'Relative elevation ('+unitName()+')',115,680,650)
  ;(values?legend.colors:palettes[+$('remStyle').value]).forEach((color,i)=>{
   c.fillStyle=color;c.fillRect(115,750+i*75,95,74);c.fillStyle='white'
   c.fillText(values?legend.labels[i]:$('remTicks').children[i].textContent,245,803+i*75)
  })
  const m=$('remMode')
  if(values){c.fillStyle='#999';c.fillRect(115,1340,95,55);c.fillStyle='white';c.fillText(isMonthly()?'Never connected':layer.value==='connectivity'?'Above level':'Dry / zero',245,1382)}else if(m.value!=='off'){
   c.fillStyle='#109fff';c.fillRect(115,1340,95,55);c.fillStyle='white'
   c.fillText(m.selectedOptions[0].text+' · '+$('remValue').textContent,245,1382,510)
  }
  const length=10**Math.floor(Math.log10(520*factor()/s))
  c.fillRect(115,1550,length*s/factor(),7);c.fillText(length+' '+unitName()+'   /   ↑ Grid north',115,1625)
  c.fillStyle='#afbfcc';c.font='32px sans-serif';c.fillText('USGS 3DEP   /   FluvGeo Architect',115,1770)
  c.fillText('Fitted profile · exploratory model',115,1820)
  if(link.checked&&m.value!=='off'){
   c.fillText('USGS 01102000 · assumed zero '+fmt(readGageZero()*scale())+' '+unitName(),115,1890,640)
   c.fillText(isMonthly()?'January 2024 UTC · 2,976 quarter hours':$('linkResult').textContent,115,1940,650)
   if(eventIndex!==null&&!isMonthly())c.fillText(source,115,1990,650)
   if(mapped){
    c.fillText('Stage · '+utc(latest.stage.time)+' · '+latest.stage.status,115,1990,650)
    c.fillText(report.children[1].textContent,115,2040,650)
   }
  }
  out.toBlob(b=>save(b,'river-relief-4k.png'))
 }
 return (dem,data)=>{
  detach(true);station=null;link.checked=false;source='';g=null;$('remPanel').hidden=true
  if(!dem)return
  station=remStation(data.long);d=dem;g=relativeGrid(d,data.long)
  canvas.width=g.w;canvas.height=g.h;canvas.style.aspectRatio=(g.w*g.sx)/(g.h*g.sy)
  const [lon,lat]=data.long[Math.floor(data.long.length/2)].ll
  $('remTitle').value=Math.abs(lon+70.893661)<.005&&Math.abs(lat-42.659817)<.004?'Ipswich River':'River reach'
  $('remPanel').hidden=false;paint();units()
 }
}
