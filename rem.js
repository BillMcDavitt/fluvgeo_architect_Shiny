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
  $('eventRead').textContent=eventIndex===null?(mapped?'USGS snapshot mapped · ':'')+'Preview · '+info+' · Press play to map':info+' · '+$('remStats').textContent.split('  ·')[0]
  chart()
 }
 function showFrame(i){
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
  if(reset)time.value=0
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
   eventIndex=null;mapped=true;source=''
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
  $('eventJump').hidden=$('eventPanel').hidden=$('linkControls').hidden=!link.checked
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
  detach(false,advance)
  if(observed){eventIndex=+obs.value;time.value=eventIndex}
  level=(h+readGageZero())*.3048-station.base
  source=observed?'Mapped observation · '+records[+obs.value][0].replace('T',' ')+' UTC':''
  units()
 }
 $('linkApply').onclick=()=>apply(false)
 $('linkUse').onclick=()=>apply(true)
 $('reviewZero').onclick=()=>$('toHydro').click()
 link.onchange=()=>{detach(true);source='';sync();describeFrame()}
 kind.onchange=sync
 window.addEventListener('zerochange',()=>{detach(true);link.checked=false;source='';sync()})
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
 function draw(){
  if(!g)return
  const mode=$('remMode').value,{wet,n,low}=floodGrid(g,level)
  const image=ctx.createImageData(g.w,g.h)
  image.data.set(base.data)
  if(mode!=='off')for(let i=0;i<wet.length;i++)if(wet[i]>=(mode==='all'?1:2)){
   const a=Math.min(1,(level-g.z[i])/1.5)
   image.data[4*i]=15;image.data[4*i+1]=162-99*a;image.data[4*i+2]=255-70*a
  }
  ctx.putImageData(image,0,0)
  const area=v=>(v*g.sx*g.sy/(unitName()==='ft'?4046.8564224:10000)).toFixed(3)+(unitName()==='ft'?' ac':' ha')
  $('remStats').textContent=area(n)+' connected  ·  '+area(low-n)+' isolated  ·  '+area(low)+' total at or below level ('+(100*low/g.count).toFixed(1)+'% of mapped area)'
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
 $('remStyle').onchange=paint;$('remMode').onchange=()=>{pause();draw()}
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
  c.fillStyle='#90e4cd';c.font='32px sans-serif';c.fillText('R I V E R   /   1 2',115,370)
  c.fillStyle='white';c.font='94px Georgia';c.fillText($('remTitle').value.trim()||'River reach',110,535,640)
  c.font='39px sans-serif';c.fillText('Relative elevation ('+unitName()+')',115,680)
  palettes[+$('remStyle').value].forEach((color,i)=>{
   c.fillStyle=color;c.fillRect(115,750+i*75,95,74);c.fillStyle='white'
   c.fillText($('remTicks').children[i].textContent,245,803+i*75)
  })
  const m=$('remMode')
  if(m.value!=='off'){
   c.fillStyle='#109fff';c.fillRect(115,1340,95,55);c.fillStyle='white'
   c.fillText(m.selectedOptions[0].text+' · '+$('remValue').textContent,245,1382,510)
  }
  const length=10**Math.floor(Math.log10(520*factor()/s))
  c.fillRect(115,1550,length*s/factor(),7);c.fillText(length+' '+unitName()+'   /   ↑ Grid north',115,1625)
  c.fillStyle='#afbfcc';c.font='32px sans-serif';c.fillText('USGS 3DEP   /   FluvGeo Architect',115,1770)
  c.fillText('Fitted profile · exploratory model',115,1820)
  if(link.checked&&m.value!=='off'){
   c.fillText('USGS 01102000 · assumed zero '+fmt(readGageZero()*scale())+' '+unitName(),115,1890,640)
   c.fillText($('linkResult').textContent,115,1940,650)
   if(eventIndex!==null)c.fillText(source,115,1990,650)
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
