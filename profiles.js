// Metric working coordinates. Native UTM for 1 m grids, local east/north for geographic grids.
function extractProfiles(d,geometry,spacing,length,reverse=false){
 if(!Number.isFinite(spacing)||!Number.isFinite(length)||spacing<1||length<2||length>5000)throw Error(typeof dist==='function'?'Use spacing ≥ '+dist(1)+' and section length from '+dist(2)+' to '+dist(5000):'Invalid spacing or length.')
 const geo=d.epsg===4269,scaleX=geo?111320*Math.cos(d.midY*Math.PI/180):1,scaleY=geo?111130:1
 const sx=d.dx*scaleX,sy=d.dy*scaleY,step=geo||d.corridor?10:1
 const project=p=>{const [x,y]=d.tr.forward(p.slice(0,2));return [(x-d.left)*scaleX,(y-d.top)*scaleY]}
 const back=([x,y])=>d.tr.inverse([x/scaleX+d.left,y/scaleY+d.top])
 function elevation([x,y]){
 const i=Math.floor(x/sx),j=Math.floor(-y/sy)
 if(i<0||j<0||i>=d.w||j>=d.h)return null
 const z=d.z[j*d.w+i]
 return Number.isFinite(z)&&z!==-9999?z:null
 }
 const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])
 const parts=geometry.type==='LineString'?[geometry.coordinates]:geometry.coordinates
 let best=[],segments=0,runs=0
 for(const part of parts){
 const points=part.map(project)
 if(reverse)points.reverse()
 let run=[]
 function end(){if(run.length>1)runs++;if(run.length>best.length)best=run;run=[]}
 let along=0,next=0
 for(let k=1;k<points.length;k++){
 const a=points[k-1],b=points[k],len=distance(a,b)
 if(!Number.isFinite(len))throw Error('Invalid reach coordinates.')
 if(!len)continue
 if(Math.max(a[0],b[0])<0||Math.min(a[0],b[0])>d.w*sx||Math.min(a[1],b[1])>0||Math.max(a[1],b[1])< -d.h*sy){
 end();along+=len;next=Math.ceil(along/step)*step;continue
 }
 for(;next<=along+len;next+=step){
 if(++segments>500000)throw Error('Select a shorter reach.')
 const p=a.map((v,j)=>v+(b[j]-v)*(next-along)/len),z=elevation(p)
 if(z===null)end()
 else run.push({p,z,s:run.length*step})
 }
 along+=len
 }
 end()
 }
 if(best.length<3)throw Error('Select or draw a longer line inside the terrain coverage.')
 const total=best.at(-1).s
 if(total/spacing>250)throw Error('Increase section spacing to keep the count below 251.')
 function at(s){
 const f=Math.max(0,Math.min(total,s))/step,i=Math.min(best.length-2,Math.floor(f))
 return best[i].p.map((x,j)=>x+(best[i+1].p[j]-x)*(f-i))
 }
 const sections=[],half=Math.ceil(length/(2*step))
 if(half*2*(1+Math.floor(total/spacing))>300000)throw Error('Shorten sections or increase spacing.')
 for(let s=0;s<=total;s+=spacing){
 const p=at(s),radius=Math.max(step,Math.min(spacing/2,15)),a=at(s-radius),b=at(s+radius),len=distance(a,b)
 if(len<1e-6)continue
 const normal=[-(b[1]-a[1])/len,(b[0]-a[0])/len]
 const samples=[]
 for(let i=-half;i<=half;i++){
 const offset=i*length/(2*half),q=p.map((v,j)=>v+normal[j]*offset)
 samples.push({s:offset,z:elevation(q),ll:back(q)})
 }
 sections.push({s,samples,id:'XS '+String(sections.length+1).padStart(2,'0'),center:back(p)})
 }
 if(!sections.length)throw Error('No usable section directions. Try a different line.')
 return {long:best.map(({p,s,z})=>({ll:back(p),s,z})),sections,total,runs,step}
}
function profilePlot(svg,points,cursor,extra=[]){
 points=points.map(p=>({s:p.s*factor(),z:p.z===null?null:p.z*factor()}));cursor*=factor()
 const valid=points.filter(r=>r.z!==null)
 if(!valid.length){svg.innerHTML='';return}
 const z=valid.map(p=>p.z),low=Math.min(...z),high=Math.max(...z),min=Math.min(low,...extra.map(v=>v*factor()))-.1,max=Math.max(high,...extra.map(v=>v*factor()))+.1
 const start=points[0].s,end=points.at(-1).s
 const X=s=>65+600*(s-start)/(end-start),Y=v=>185-152*(v-min)/(max-min)
 let body='<g fill="#325559" font-size="14"><text x="8" y="16">Elevation ('+unitName()+')</text>'
 for(let i=0;i<=4;i++){
 const v=min+(max-min)*i/4,s=start+(end-start)*i/4
 body+='<path stroke="#dae5e0" d="M65 '+Y(v)+'H665"/><text x="59" text-anchor="end" y="'+(Y(v)+4)+'">'+v.toFixed(2)+'</text><text x="'+X(s)+'" text-anchor="middle" y="208">'+Number(s.toFixed(1))+'</text>'
 }
 let path='',pen='M'
 for(const p of points){
 if(p.z===null){pen='M';continue}
 path+=pen+X(p.s).toFixed(2)+' '+Y(p.z).toFixed(2);pen='L'
 }
 svg.innerHTML=body+'</g><path fill="none" stroke="#006a62" stroke-width="2.5" d="'+path+'"/><path stroke="#b34413" stroke-width="2" stroke-dasharray="5 4" d="M'+X(cursor)+' 25V185"/>'
 svg.setAttribute('aria-label','DEM elevation from '+low.toFixed(2)+' to '+high.toFixed(2)+' '+unitName()+', '+valid.length+' valid samples')
}
function initProfiles(map){
 const rem=initREM()
 const layer=L.layerGroup().addTo(map)
 let dem,reach,results,lines=[],index=0
 const bank=initBank(select,download)
 let savedSpacing,spacingM=25,spanM=120
 function labels(){
 for(const [id,v,min,max] of [['spacing',spacingM,1,Infinity],['span',spanM,2,5000]]){
 const el=$(id);el.min=min*factor();if(isFinite(max))el.max=max*factor()
 el.value=+(v*factor()).toFixed(2)
 }
 if(!results)return
 results.sections.forEach((r,i)=>{
 const label=r.id+' · '+dist(r.s)
 lines[i].setTooltipContent(label);$('sectionChoice').options[i].textContent=label
 })
 const complete=results.sections.filter(r=>r.samples.every(p=>p.z!==null)).length
 message(dist(results.total)+' along the longest continuous DEM segment · '+lines.length+' sections · '+complete+' complete'+(results.runs>1?' · Other disconnected segments omitted.':''))
 select(index)
 }
 window.addEventListener('displayunits',labels)
 const message=s=>$('profileStatus').textContent=s
 function clear(){
 rem(null)
 window.dispatchEvent(new CustomEvent('sensitivitydata',{detail:null}))
 window.dispatchEvent(new CustomEvent('scenariochange',{detail:null}));results=null;layer.clearLayers();lines=[];$('plots').hidden=true
 $('generate').disabled=!dem||!reach
 message(!dem?'Choose Get terrain above to start.':!reach?'Select a blue reach on the map or draw a centerline.':'Ready to sample the selected line. Distances follow line order.')
 }
 function select(i){
 index=i;bank(results,i);$('sectionChoice').selectedIndex=i
 const section=results.sections[i]
 lines.forEach((l,k)=>l.setStyle({color:k===i?'#ad2d00':'#482c7c',weight:k===i?5:2,opacity:k===i?1:.78}))
 lines[i].bringToFront()
 profilePlot($('longPlot'),results.long,section.s)
 profilePlot($('xsPlot'),section.samples,0)
 const missing=section.samples.filter(p=>p.z===null).length
 $('sampleInfo').textContent=section.id+' · '+dist(section.s)+' along line · '+(missing?missing+' samples outside valid terrain. Shorten the section to analyze.':'Full terrain coverage')
 $('analyze').disabled=missing>0
 $('previous').disabled=!i;$('next').disabled=i===lines.length-1
 }
 function generate(){
 clear()
 if(!reach||!dem)return
 try{
 results=extractProfiles(dem,reach.geometry,spacingM,spanM,$('reverse').checked)
 $('sectionChoice').replaceChildren()
 results.sections.forEach((r,i)=>{
 const path=L.polyline(r.samples.filter((_,k,a)=>!k||k===a.length-1).map(p=>[p.ll[1],p.ll[0]])).addTo(layer)
 path.bindTooltip(r.id+' · '+dist(r.s)).on('click',()=>select(i))
 lines.push(path);$('sectionChoice').add(new Option(r.id+' · '+dist(r.s),i))
 })
 const start=results.long[0].ll
 L.circleMarker([start[1],start[0]],{radius:5,color:'#102e30',fillColor:'white',fillOpacity:1}).bindTooltip('Start · 0').addTo(layer)
 $('plots').hidden=false
 index=Math.floor(lines.length/2);labels();rem(dem,results)
 }catch(e){message(e.message)}
 }
 $('generate').onclick=generate
 $('spacing').oninput=e=>{spacingM=+e.target.value/factor();clear()}
 $('span').oninput=e=>{spanM=+e.target.value/factor();clear()}
 $('reverse').oninput=clear
 $('sectionChoice').onchange=e=>select(e.target.selectedIndex)
 $('previous').onclick=()=>select(index-1)
 $('next').onclick=()=>select(index+1)
 $('longPlot').onclick=e=>{
 const rect=e.currentTarget.getBoundingClientRect(),s=(700*(e.clientX-rect.left)/rect.width-65)/600*results.total
 let nearest=0
 results.sections.forEach((r,i)=>{if(Math.abs(r.s-s)<Math.abs(results.sections[nearest].s-s))nearest=i})
 select(nearest)
 }
 $('analyze').onclick=()=>{
 const section=results.sections[index]

 loadData('station,elevation\n'+section.samples.map(p=>[p.s,p.z].join(',')).join('\n'),section.id+' · DEM profile','m')
 const h=bank.level()
 if(h*factor()>=lo&&h*factor()<=hi){waterM=h;$('stage').value=+(h*factor()).toFixed(2);draw()}
 else $('err').textContent='Candidate outside this profile. Showing the default survey level.'
 showMap(false);window.scrollTo(0,0)
 }
 function download(name,content,type='text/csv'){
 const a=document.createElement('a')
 a.download=name;a.href=URL.createObjectURL(new Blob([content],{type}));a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),5000)
 }
 const row=p=>[p.s*factor(),p.z===null?'':p.z*factor(),...p.ll].join(',')
 $('longCSV').onclick=()=>download('longitudinal.csv','distance_'+unitName()+',elevation_'+unitName()+',longitude,latitude\n'+results.long.map(row).join('\n'))
 $('xsCSV').onclick=()=>download('sections.csv','section,chainage_'+unitName()+',offset_'+unitName()+',elevation_'+unitName()+',longitude,latitude\n'+results.sections.flatMap(r=>r.samples.map(p=>r.id+','+r.s*factor()+','+row(p))).join('\n'))
 $('xsGeo').onclick=()=>{
 const line=(properties,coordinates)=>({type:'Feature',properties,geometry:{type:'LineString',coordinates}})
 const features=[line({kind:'centerline'},results.long.map(p=>p.ll)),...results.sections.map(r=>line({kind:'section',id:r.id,['chainage_'+unitName()]:r.s*factor(),missing:r.samples.filter(p=>p.z===null).length},[r.samples[0].ll,r.samples.at(-1).ll]))]
 download('profile-lines.geojson',JSON.stringify({type:'FeatureCollection',features}),'application/geo+json')
 }
 labels();clear()
 return {terrain(d){dem=d;clear();if(d?.corridor&&savedSpacing===undefined){savedSpacing=spacingM;spacingM=Math.max(100,spacingM);labels()}else if(!d?.corridor&&savedSpacing!==undefined){spacingM=savedSpacing;savedSpacing=undefined;labels()}if(d&&reach)generate()},reach(f){reach=f;clear();if(dem&&f)generate()}}
}