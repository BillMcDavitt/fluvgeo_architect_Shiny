// Internal lengths and trial heights in metres. Derivatives never bridge missing values.
function trialGrid(low,high,step){
 if(![low,high,step].every(Number.isFinite)||low<=0||high<=low||step<=0||high>100)throw Error('Enter positive heights in increasing order, with a positive step and a maximum of 100 m.')
 const n=Math.floor((high-low)/step+1e-8)+1
 if(n<5||n>201)throw Error('Adjust the step to produce 5–201 heights.')
 return Array.from({length:n},(_,i)=>+(low+step*i).toFixed(10))
}
function sweepSection(section,trend,heights,reference){
 const rows=heights.map(h=>{
 const r=assess(section,trend,h)
 const error=reference&&r.width?['width','mean','area'].reduce((sum,key)=>sum+Math.abs(100*(r[key]/reference[key]-1)),0)/3:null
 return {...r,h,error}
 })
 let peak=-1,match=-1
 for(let i=0;i<rows.length;i++){
 const r=rows[i],a=rows[i-1],b=rows[i+1]
 if(a?.width&&r.width&&b?.width)r.rate=(b.width-a.width)/(b.h-a.h)
 if(Number.isFinite(r.error)&&(match<0||r.error<rows[match].error))match=i
 }
 for(let i=2;i<rows.length-2;i++){
 const v=rows[i].rate
 if(v>0&&v>rows[i-1].rate+1e-7&&v>rows[i+1].rate+1e-7){
 rows[i].peak=true
 // A newly connected depression below the previous waterline can cause a width jump.
 const lower=rows[i-1],upper=rows[i+1]
 rows[i].connection=section.samples.some(p=>p.s>upper.left&&p.s<upper.right&&(p.s<lower.left||p.s>lower.right)&&p.z<lower.level)
 if(peak<0||v>rows[peak].rate)peak=i
 }
 }
 return {rows,peak,match}
}
function sweepReach(data,heights,reference){
 const trend=fitTrend(data.long)
 const series=data.sections.map(s=>sweepSection(s,trend,heights,reference))
 const summary=heights.map((h,i)=>{
 const rows=series.map(s=>s.rows[i]),r={h}
 for(const k of ['width','area','mean','wd','rate','er','error']){
 const vals=rows.map(x=>x[k]).filter(Number.isFinite)
 r[k]=median(vals);r[k+'Count']=vals.length
 }
 return r
 })
 return {series,summary}
}
function hydroTrial(r,zero,records){
 if(!r?.width||!Number.isFinite(zero))return {}
 const stage=r.level/.3048-zero,q=interpolate(records.rating,stage)
 return {stage,q,exceed:q===null?null:records.peaks.filter(x=>x[1]>=q).length}
}
function sensitivityPlot(svg,xs,curves,cursor,xlab,ylab,scatter=false){
 const values=curves.flat().filter(Number.isFinite)
 if(!values.length){svg.setAttribute('aria-label','No valid values in this range');svg.innerHTML='<text x="420" y="140" text-anchor="middle">No valid values in this range</text>';svg.onclick=null;return}
 const bottom=Math.min(...values),top=Math.max(...values),dy=(top-bottom||1)*.07
 const min=Math.max(0,bottom-dy),max=top+dy
 const X=x=>78+726*(x-xs[0])/(xs.at(-1)-xs[0]||1),Y=y=>228-184*(y-min)/(max-min)
 const label=v=>Number(v.toFixed(3))
 let body='<g fill="#24484b" font-size="14"><text x="10" y="21">'+ylab+'</text><text x="440" y="279" text-anchor="middle">'+xlab+'</text>'
 for(let i=0;i<=4;i++){
 const x=xs[0]+(xs.at(-1)-xs[0])*i/4,y=min+(max-min)*i/4
 body+='<path d="M78 '+Y(y)+'H804" stroke="#d6e0de"/><text x="71" y="'+(Y(y)+5)+'" text-anchor="end">'+label(y)+'</text><text x="'+X(x)+'" y="251" text-anchor="middle">'+label(x)+'</text>'
 }
 body+='<path stroke="#374854" stroke-dasharray="3 4" d="M'+X(xs[cursor])+' 34V228"/>'
 curves.forEach((values,k)=>{
 const color=k?'#a65112':'#00695e'
 let path='',pen='M'
 values.forEach((v,i)=>{
 if(!Number.isFinite(v)){pen='M';return}
 const x=X(xs[i]),y=Y(v),r=i===cursor?6:scatter?4:1.8
 path+=pen+x+' '+y;pen='L'
 body+='<rect x="'+(x-r)+'" y="'+(y-r)+'" width="'+2*r+'" height="'+2*r+'" fill="'+color+'" rx="'+(scatter&&k?0:r)+'" transform="rotate(45 '+x+' '+y+')"/>'
 })
 if(!scatter)body+='<path fill="none" stroke="'+color+'" stroke-width="2.3" stroke-dasharray="'+(k?'7 5':'none')+'" d="'+path+'"/>'
 })
 svg.innerHTML=body+'</g>'
 svg.setAttribute('aria-label',ylab+' versus '+xlab)
 return e=>{
 const b=svg.getBoundingClientRect(),target=840*(e.clientX-b.left)/b.width
 let best=0
 xs.forEach((x,i)=>{if(Math.abs(X(x)-target)<Math.abs(X(xs[best])-target))best=i})
 return best
 }
}
function initSensitivity(){
 let lastIndex=-1,data,apply,analysis,index=0,cursor=0,near=-1,heights,range=[.1,2,.05],dirty=false,pending=1
 const keys=['width','area','mean','wd','rate','er','error']
 const names=['Width','Area','Hydraulic depth','Width / depth','Widening rate','Entrenchment ratio','Regional difference']
 const f=()=>factor(),u=()=>unitName(),finite=Number.isFinite
 const num=x=>finite(x)?+x.toFixed(5):''
 const fmt=(x,d=2)=>finite(x)?x.toFixed(d):'—'
 const val=(x,k)=>finite(x)?x*f()**(k==='area'?2:['width','mean'].includes(k)?1:0):null
 const suffix=k=>k==='area'?u()+'²':['width','mean'].includes(k)?u():k==='error'?'%':k==='rate'?u()+'/'+u():''
 const metric=(r,k)=>finite(r?.[k])?fmt(val(r[k],k))+' '+suffix(k):'—'
 const rel=i=>i<0?'—':dist(heights[i])
 const zero=()=>$('assume').checked?readGageZero():null
 const fields=['sFrom','sTo','sStep']
 function inputs(){
 fields.forEach((id,i)=>{$(id).value=num(range[i]*f())})
 dirty=false
 }
 function run(h=pending){
 try{
 const values=dirty?fields.map((id,i)=>$(id).valueAsNumber===num(range[i]*f())?range[i]:$(id).valueAsNumber/f()):range
 const grid=trialGrid(...values)
 if(grid.length*data.sections.reduce((n,r)=>n+r.samples.length,0)>15000000)throw Error('Reduce the number of heights or section samples.')
 const gage=nearestCandidate(data.sections)
 near=gage?data.sections.findIndex(s=>s.id===gage.id):-1
 const model=regionalModels[$('sRegion').selectedIndex]
 const ref=near<0?null:{width:rhg(model,'width',125)*.3048,mean:rhg(model,'depth',125)*.3048,area:rhg(model,'area',125)*.3048**2}
 range=values;heights=grid
 analysis=sweepReach(data,grid,ref)
 cursor=grid.reduce((b,v,i)=>Math.abs(v-h)<Math.abs(grid[b]-h)?i:b,0)
 $('sCursor').max=grid.length-1
 $('sRegion').disabled=near<0
 dirty=false
 $('sOutput').hidden=false
 render()
 }catch(e){$('sNotice').textContent=e.message;$('sOutput').hidden=true;dirty=true}
 }
 function render(){
 const {series,summary}=analysis,section=data.sections[index],line=series[index],r=line.rows[cursor],k=$('sMeasure').value
 const med=summary[cursor],h=heights[cursor],peak=line.peak,match=line.match
 $('sNotice').textContent=heights.length+' trials × '+series.length+' sections · '+dist(heights[0])+' to '+dist(heights.at(-1))+' above trend'
 $('sSection').replaceChildren(...data.sections.map(t=>new Option(t.id+' · '+dist(t.s),t.id)))
 $('sSection').selectedIndex=index
 $('sCursor').value=cursor
 const pick=sensitivityPlot($('sPlot'),heights.map(x=>x*f()),[line.rows.map(p=>val(p[k],k)),summary.map(p=>val(p[k],k))],cursor,'Height above trend ('+u()+')',names[keys.indexOf(k)]+' '+suffix(k))
 $('sPlot').onclick=pick?e=>{cursor=pick(e);render()}:null
 $('sDetail').textContent=section.id+' · '+dist(h)+' above trend · elevation '+dist(r.level)+' · '+r.status+'. '+names[keys.indexOf(k)]+' · section '+metric(r,k)+' · median '+metric(med,k)+' ('+med[k+'Count']+' valid).'
 $('sCards').innerHTML=keys.map((key,i)=>'<div>'+names[i]+'<strong>'+metric(r,key)+'</strong></div>').join('')
 $('sApply').disabled=!r.width
 $('sPeak').disabled=peak<0;$('sMatch').disabled=match<0
 $('sBench').textContent=peak<0?'No interior widening peak with enough surrounding data.':'Strongest local widening at '+rel(peak)+' above trend (elevation '+dist(line.rows[peak].level)+'), '+metric(line.rows[peak],'rate')+'. '+(line.rows[peak].connection?'The model connects to a previously separate low area here. Check the terrain before interpreting this as a bench.':'Inspect the cross section for a possible bench. Confirm with field evidence.')
 $('sFit').textContent=near<0?'Ipswich reference unavailable outside the gage vicinity.':match<0?'No valid two-bank geometry for comparison.':'Smallest mean absolute difference from regional width, depth and area at '+rel(match)+' above trend · '+metric(line.rows[match],'error')+'.'+(match===0||match===heights.length-1?' This is a range endpoint.':'')
 $('sNear').disabled=near<0
 const gr=series[near]?.rows[cursor],obs=hydroTrial(gr,zero(),ipswichRecords)
 $('sFlow').textContent=near<0?'No section lies within 100 m of this gage.':data.sections[near].id+' is closest to the gage. At this reach-wide height, '+(!gr.width?'both banks are not captured.':!finite(zero())?'review and enable the assumed gage zero for an exploratory comparison.':!finite(obs.q)?'the implied stage is outside rating 35.':'assumed zero '+dist(zero()*.3048)+' gives stage '+dist(obs.stage*.3048)+' and '+fmt(obs.q*(.3048*f())**3)+' '+u()+'³/s. '+obs.exceed+' of 95 annual peaks equaled or exceeded that discharge.')
 const pos=sensitivityPlot($('sReach'),data.sections.map(t=>t.s*f()),['peak','match'].map(key=>series.map(t=>t[key]<0?null:heights[t[key]]*f())),index,'Distance along line ('+u()+')','Trial height ('+u()+')',true)
 $('sReach').onclick=pos?e=>{index=pos(e);render()}:null
 $('sHead').innerHTML='<tr><th>Section</th><th>Distance ('+u()+')</th><th>Widening</th><th>Regional</th><th>Valid trials</th></tr>'
 $('sRows').innerHTML=series.map((t,i)=>'<tr class="'+(i===index?'activeRow':'')+'"><td><button data-id="'+i+'">'+data.sections[i].id+'</button></td><td>'+fmt(data.sections[i].s*f())+'</td><td>'+rel(t.peak)+'</td><td>'+rel(t.match)+'</td><td>'+t.rows.filter(p=>p.width).length+'</td></tr>').join('')
 }
 function exportTrials(summaryOnly){
 const model=near<0?'':$('sRegion').value
 const units=['width_'+u(),'area_'+u()+'2','hydraulic_depth_'+u(),'width_depth','dW_dH','entrenchment','regional_error_pct']
 const cols=['height_'+u(),'model',...units]
 const out=[]
 if(summaryOnly){
 out.push([...cols,...units.map(c=>'n_'+c),'gage_section','zero_'+u(),'stage_'+u(),'rating_'+u()+'3_s','annual_peaks_ge_of_95'])
 analysis.summary.forEach((r,i)=>{
 const site=analysis.series[near]?.rows[i],obs=hydroTrial(site,zero(),ipswichRecords)
 out.push([num(r.h*f()),model,...keys.map(k=>num(val(r[k],k))),...keys.map(k=>r[k+'Count']),site?.id,near>=0&&finite(zero())?num(zero()*.3048*f()):'',num(obs.stage*.3048*f()),finite(obs.q)?num(obs.q*(.3048*f())**3):'',obs.exceed])
 })
 }else{
 out.push(['section','distance_'+u(),'elevation_'+u(),...cols,'local_peak','strongest_peak','closest_match','newly_connected_low_at_peak','status'])
 analysis.series.forEach(t=>t.rows.forEach((r,i)=>out.push([r.id,num(r.s*f()),num(r.level*f()),num(r.h*f()),model,...keys.map(k=>num(val(r[k],k))),+!!r.peak,+(t.peak===i),+(t.match===i),+!!r.connection,r.status])))
 }
 const a=document.createElement('a')
 a.download='sensitivity-'+(summaryOnly?'reach':'sections')+'-'+u()+'.csv'
 a.href=URL.createObjectURL(new Blob([out.map(v=>v.join(',')).join('\n')],{type:'text/csv'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
 }
 function open(){
 for(const id of ['mapview','sections','hydrology','regional'])$(id).hidden=true
 for(const id of ['maps','sectionsBtn','hydroBtn','regionalBtn'])$(id).setAttribute('aria-pressed',false)
 $('sensitivity').hidden=false;$('sensBtn').setAttribute('aria-pressed',true)
 $('sEmpty').hidden=!!data;$('sWork').hidden=!data
 if(data){inputs();run(analysis?heights[cursor]:pending)}
 window.scrollTo(0,0)
 }
 $('sensBtn').onclick=$('sJump').onclick=open
 for(const id of ['maps','sectionsBtn','hydroBtn','regionalBtn','toHydro'])$(id).addEventListener('click',()=>{
 $('sensitivity').hidden=true;$('sensBtn').setAttribute('aria-pressed',false)
 },true)
 $('sStart').onclick=async()=>{
 $('sStart').disabled=true
 $('sIntro').textContent='Retrieving the DEM and extracting profiles…'
 if(!$('retrieve').disabled) $('retrieve').click()
 const started=Date.now()
 while(!data&&$('retrieve').disabled&&Date.now()-started<45000)await new Promise(resolve=>setTimeout(resolve,300))
 $('sStart').disabled=false
 $('sIntro').textContent=data?'Profiles ready.':'Open Study area to check the boundary, DEM status and selected reach. '+$('progress').textContent
 }
 $('sMap').onclick=()=>{$('maps').click();$('retrieve').scrollIntoView({block:'center'})}
 $('sZero').onclick=()=>$('toHydro').click()
 fields.forEach(id=>$(id).oninput=()=>{dirty=true;$('sOutput').hidden=true;$('sNotice').textContent='Choose Run analysis to update the curves.'})
 $('sRun').onclick=()=>run()
 $('sReset').onclick=()=>{range=[.1,2,.05];inputs();run(1)}
 $('sRegion').onchange=()=>run(heights[cursor])
 $('sSection').onchange=e=>{index=e.target.selectedIndex;render()}
 $('sRows').onclick=e=>{if(e.target.dataset.id!==undefined){index=+e.target.dataset.id;render();$('sSection').scrollIntoView({block:'center'})}}
 $('sMeasure').onchange=render
 $('sCursor').oninput=e=>{cursor=+e.target.value;render()}
 $('sNear').onclick=()=>{index=near;render()}
 for(const [id,key,plot] of [['sPeak','peak','rate'],['sMatch','match','error']])$(id).onclick=()=>{cursor=analysis.series[index][key];$('sMeasure').value=plot;render();$('sPlot').scrollIntoView({block:'center'})}
 $('sDownload').onclick=()=>exportTrials(false)
 $('sSummary').onclick=()=>exportTrials(true)
 $('sApply').onclick=()=>{const i=index,h=heights[cursor];$('maps').click();apply(i,h);$('bfTitle').scrollIntoView({block:'center'})}
 window.addEventListener('displayunits',()=>{
 if(data&&!$('sensitivity').hidden){inputs();run(analysis?heights[cursor]:pending)}
 })
 window.addEventListener('sensitivitydata',e=>{
 const p=e.detail
 if(!p){data=null;analysis=null;apply=null}
 else{
 if(data===p.data&&p.offset===pending&&p.index===lastIndex)return
 lastIndex=p.index;analysis=null
 data=p.data;index=p.index;pending=p.offset;apply=p.apply
 }
 if(!$('sensitivity').hidden)open()
 })
}
initSensitivity()
