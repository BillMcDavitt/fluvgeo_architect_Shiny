function interpolate(pairs,x){
 if(!Number.isFinite(x)||x<pairs[0][0]||x>pairs.at(-1)[0])return null
 const i=pairs.findIndex(r=>r[0]>=x)
 if(i===0)return pairs[0][1]
 const [a,b]=pairs[i-1],[c,d]=pairs[i]
 return b+(x-a)*(d-b)/(c-a)
}
function ranks(rows){
 const n=rows.length
 return rows.slice().sort((a,b)=>b[1]-a[1]).map(([date,q],i)=>[(i+1)/(n+1),q,date])
}
function nearestCandidate(sections){
 let best=null
 for(const r of sections){
 const [x,y]=r.center
 const distance=Math.hypot((x+70.893661)*81900,(y-42.659817)*111120)
 if(!best||distance<best.distance)best={...r,distance}
 }
 return best&&best.distance<=100?best:null
}
function seriesFrom(data,stage){
 if(!data.features||data.links?.some(l=>l.rel==='next'))throw Error('Response incomplete. Choose a shorter range.')
 const seen=new Set(),rows=[]
 for(const {properties:p} of data.features){
 if(p.monitoring_location_id!=='USGS-01102000'||p.parameter_code!==(stage?'00065':'00060')||p.statistic_id!==(stage?'00011':'00003')||p.unit_of_measure!==(stage?'ft':'ft^3/s'))throw Error('Unexpected station, parameter or units.')
 if(p.value==null||String(p.value).trim()===''||!Number.isFinite(+p.value)||+p.value===-999999)continue
 const date=stage?new Date(p.time).toISOString().slice(0,16):p.time
 if(seen.has(date))throw Error('Duplicate observations returned.')
 seen.add(date)
 rows.push([date,+p.value,(p.qualifier||[]).join('|'),p.approval_status])
 }
 if(rows.length<2)throw Error('Fewer than two valid readings. Choose another range.')
 return rows.sort((a,b)=>a[0].localeCompare(b[0]))
}
let readGageZero
function initHydrology(){
 const {daily,stage,peaks,rating}=ipswichRecords
 let q=daily,h=stage,zero=19.83,trial=5,candidate=null
 readGageZero=()=>zero
 let duration=ranks(q),flood=ranks(peaks)
 const scale=()=>unitName()==='ft'?1:.3048
 const fu=()=>unitName()+'³/s'
 const Q=v=>v*scale()**3,H=v=>v*scale()
 const fmt=x=>x.toLocaleString('en-US',{maximumFractionDigits:Math.abs(x)<1?4:2})
 const discharge=x=>fmt(Q(x))+' '+fu(),height=x=>fmt(H(x))+' '+unitName()
 const stats=(id,items)=>{$(id).innerHTML=items.map(([a,b])=>'<div>'+a+'<strong>'+b+'</strong></div>').join('')}
 const pct=(data,v)=>fmt(100*data.filter(r=>r[1]>=v).length/data.length)+'%'
 const yr=s=>+s.slice(0,4)+(+s.slice(5,7)>=10?1:0)
 const date=t=>new Date(t).toISOString().slice(0,10)
 function chart(id,pts,xTitle,yTitle,tick,tip,opts={}){
 const host=$(id),x0=pts[0][0],x1=pts.at(-1)[0],ys=pts.map(p=>p[1])
 let low=opts.tight?Math.min(...ys):Math.min(0,...ys),high=Math.max(...ys)
 if(high===low)high++
 const X=n=>86+772*(n-x0)/(x1-x0),Y=n=>238-202*(n-low)/(high-low)
 let svg='<div class="hchart"><svg viewBox="0 0 920 306" role="img" aria-label="'+xTitle+' and '+yTitle+'"><g fill="#24484b" font-size="14"><text x="10" y="19">'+yTitle+'</text>'
 for(let i=0;i<=4;i++){
 const x=x0+i*(x1-x0)/4,y=low+i*(high-low)/4
 svg+='<path d="M86 '+Y(y)+'H858" stroke="#dce7e4"/><text text-anchor="end" x="79" y="'+(Y(y)+5)+'">'+fmt(y)+'</text><text x="'+X(x)+'" y="261" text-anchor="middle">'+tick(x)+'</text>'
 }
 let path=''
 pts.forEach(([x,y],i)=>{if(opts.dots)svg+='<circle fill="#067369" cx="'+X(x)+'" cy="'+Y(y)+'" r="3.4"/>'
 else path+=(!i||x-pts[i-1][0]>opts.gap?'M':'L')+X(x).toFixed(2)+' '+Y(y).toFixed(2)})
 host.innerHTML=svg+'<text text-anchor="middle" x="472" y="294">'+xTitle+'</text></g><path d="'+path+'" fill="none" stroke="#076f68" stroke-width="2"/><circle r="5" fill="#bd4811" stroke="white"/></svg></div><output class="hread"></output><input aria-label="Inspect '+xTitle+'" type="range" min="0" max="'+(pts.length-1)+'" value="0">'
 const el=host.querySelector('svg'),dot=el.lastElementChild,read=host.querySelector('output'),slider=host.querySelector('input')
 function pick(i){
 slider.value=i;dot.setAttribute('cx',X(pts[i][0]));dot.setAttribute('cy',Y(pts[i][1]));read.textContent=tip(i)
 }
 slider.oninput=()=>pick(+slider.value)
 el.onpointermove=el.onclick=e=>{
 const b=el.getBoundingClientRect(),target=(e.clientX-b.left)*920/b.width
 let i=0
 for(let j=1;j<pts.length;j++)if(Math.abs(X(pts[j][0])-target)<Math.abs(X(pts[i][0])-target))i=j
 pick(i)
 }
 pick(opts.index??pts.length-1)
 }
 function records(prefix,rows,isH){
 const convert=isH?H:Q,format=isH?height:discharge
 const points=rows.map(([s,v])=>[Date.parse(s+(isH?'Z':'')),convert(v)])
 const max=rows.reduce((a,b)=>a[1]>=b[1]?a:b)
 const n=rows.filter(r=>r[3]!=='Approved').length
 stats(prefix+'Stats',[[isH?'Readings':'Days',rows.length.toLocaleString()],['Minimum',format(Math.min(...rows.map(r=>r[1])))],['Maximum',format(max[1])],['Unapproved',n]])
 chart(prefix+'Plot',points,isH?'Time (UTC)':'Observation date',isH?'Gage height ('+unitName()+')':'Discharge ('+fu()+')',t=>isH?new Date(t).toISOString().slice(5,16).replace('T',' '):date(t),i=>rows[i][0]+' · '+format(rows[i][1])+' · '+rows[i].slice(2).filter(Boolean).join(' · '),{tight:isH,gap:isH?900001:86400001,index:rows.indexOf(max)})
 }
 function describe(prefix,rows,source){
 $(prefix+'Note').textContent=source+' · '+rows[0][0]+' through '+rows.at(-1)[0]+' · '+rows.filter(r=>r[2]).length+' qualified values. Missing readings are omitted.'
 }
 function renderDaily(){
 records('q',q,false)
 chart('durationPlot',duration.map(([p,v])=>[p*100,Q(v)]),'Exceedance probability (%)','Daily mean ('+fu()+')',x=>fmt(x),i=>fmt(duration[i][0]*100)+'% · '+discharge(duration[i][1]))
 stats('qCuts',[.1,.5,.9].map(p=>['Q'+Math.round(p*100),duration.length<10?'Too few days':discharge(interpolate(duration,p))]))
 }
 const periods=[2,5,10,25,50]
 function renderPeaks(){
 stats('peakStats',[['Water years',peaks.length],['Largest peak',discharge(flood[0][1])],['Occurred',flood[0][2]],['Estimated',peaks.filter(p=>p[2].includes('2')).length]])
 chart('peakPlot',peaks.map(p=>[yr(p[0]),Q(p[1])]),'Water year','Peak ('+fu()+')',Math.round,i=>peaks[i][0]+' · '+discharge(peaks[i][1])+' · code '+peaks[i][2],{dots:true,index:peaks.findIndex(r=>r[0]===flood[0][2])})
 const sorted=flood.slice().reverse()
 chart('freqPlot',sorted.map(([p,v])=>[Math.log10(1/p),Q(v)]),'Return period (years, log scale)','Peak ('+fu()+')',x=>fmt(10**x),i=>fmt(1/sorted[i][0])+' yr · '+discharge(sorted[i][1])+' · '+sorted[i][2],{dots:true})
 $('freqTable').innerHTML='<table><tr><th>Years</th><th>Annual exceedance</th><th>Estimated peak</th></tr>'+periods.map(t=>'<tr><td>'+t+'</td><td>'+100/t+'%</td><td>'+discharge(interpolate(flood,1/t))+'</td></tr>').join('')+'</table>'
 }
 function compare(){
 const out=$('compare')
 out.textContent=''
 $('hCandidate').textContent=candidate?candidate.id+' · '+dist(candidate.distance)+' from published gage coordinates · candidate elevation '+dist(candidate.level)+' · '+candidate.status:'Use Get terrain in the Ipswich example to generate a section within 100 m of the gage.'
 if(!candidate||!$('assume').checked)return
 if(!candidate.width){out.textContent='No complete bank crossings at this section. Adjust the scenario.';return}
 if(!Number.isFinite(zero)){out.textContent='Enter an assumed gage zero.';return}
 const s=candidate.level/.3048-zero,v=interpolate(rating,s)
 out.textContent='Implied stage '+height(s)+' · '+(v===null?'Outside the rating. No extrapolation.':'Rating estimate '+discharge(v)+'. Equaled or exceeded by '+pct(q,v)+' of loaded daily flows, '+pct(h,s)+' of loaded gage readings and '+pct(peaks,v)+' of annual peaks. Daily period '+q[0][0]+' to '+q.at(-1)[0]+'. Stage period '+h[0][0].slice(0,10)+' to '+h.at(-1)[0].slice(0,10)+' UTC. Peaks cover water years 1931–2025.')
 }
 function lookup(){
 const value=interpolate(rating,trial)
 $('ratingValue').textContent=value===null?'Enter a stage from '+height(2)+' to '+height(10.7):'Estimated discharge · '+discharge(value)
 }
 function renderRating(){
 $('ratingLabel').textContent='Stage ('+unitName()+')'
 $('zeroLabel').textContent='Assumed gage zero ('+unitName()+', NAVD88)'
 $('ratingStage').value=Number.isFinite(trial)?+H(trial).toFixed(5):''
 $('gageZero').value=Number.isFinite(zero)?+H(zero).toFixed(6):''
 chart('ratingPlot',rating.map(([s,v])=>[H(s),Q(v)]),'Gage height ('+unitName()+')','Discharge ('+fu()+')',fmt,i=>height(rating[i][0])+' · '+discharge(rating[i][1]),{index:300})
 lookup();compare()
 }
 $('ratingStage').oninput=e=>{trial=e.target.valueAsNumber/scale();lookup()}
 $('gageZero').oninput=e=>{zero=e.target.valueAsNumber/scale();compare();window.dispatchEvent(new Event('zerochange'))}
 $('assume').onchange=compare
 function render(){renderDaily();records('h',h,true);renderPeaks();renderRating()}
 function save(id,name,cols,rows){
 $(id).onclick=()=>{
 const safe=x=>typeof x==='number'?+x.toPrecision(12):typeof x==='string'?'"'+x.replaceAll('"','""')+'"':x
 const text=[cols(),...rows()].map(r=>r.map(safe).join(',')).join('\n')
 const link=document.createElement('a')
 link.download='01102000-'+name+'-'+unitName()+'.csv'
 link.href=URL.createObjectURL(new Blob([text],{type:'text/csv'}));link.click();setTimeout(()=>URL.revokeObjectURL(link.href),5000)
 }
 }
 const flowCol=()=>unitName()+'3_s'
 save('qFile','daily',()=>['date',flowCol(),'qualifiers','approval'],()=>q.map(([t,v,...other])=>[t,Q(v),...other]))
 save('hFile','stage',()=>['time_utc','stage_'+unitName(),'qualifiers','approval'],()=>h.map(([t,v,...other])=>[t,H(v),...other]))
 save('durationFile','duration',()=>['exceedance_pct',flowCol(),'date'],()=>duration.map(([p,v,t])=>[100*p,Q(v),t]))
 save('peakFile','peaks',()=>['water_year','date',flowCol(),'peak_codes','stage_'+unitName(),'stage_codes','rank_years'],()=>peaks.map(([t,v,c,s,g])=>[yr(t),t,Q(v),c,s===null?'':H(s),g,1/flood.find(r=>r[2]===t)[0]]))
 save('freqFile','frequency',()=>['years','annual_exceedance_pct',flowCol()],()=>periods.map(t=>[t,100/t,Q(interpolate(flood,1/t))]))
 save('ratingFile','rating35',()=>['stage_'+unitName(),flowCol()],()=>rating.map(([s,v])=>[H(s),Q(v)]))
 for(const prefix of ['q','h']){
 const isH=prefix==='h',start=$(prefix+'Start'),end=$(prefix+'End'),load=$(prefix+'Load'),reset=$(prefix+'Reset'),note=$(prefix+'Note')
 function apply(rows,source){
 if(isH){h=rows;records('h',h,true)}else{q=rows;duration=ranks(q);renderDaily()}
 describe(prefix,rows,source);compare()
 }
 reset.onclick=()=>{start.value=start.defaultValue;end.value=end.defaultValue;apply(isH?stage:daily,'Bundled example')}
 load.onclick=async()=>{
 const days=(end.valueAsNumber-start.valueAsNumber)/86400000+1
 describe(prefix,isH?h:q,'Displayed record');const old=note.textContent
 if(!(days>=1&&days<=(isH?31:4000))){describe(prefix,isH?h:q,'Still displayed');note.textContent+=' Select 1–'+(isH?31:4000)+' days.';return}
 const range=start.value+(isH?'T00:00:00Z':'')+'/'+end.value+(isH?'T23:59:59Z':'')
 const url='https://api.waterdata.usgs.gov/ogcapi/v0/collections/'+(isH?'continuous':'daily')+'/items?monitoring_location_id=USGS-01102000&parameter_code='+(isH?'00065':'00060&statistic_id=00003')+'&limit=10000&f=json&datetime='+range
 load.disabled=reset.disabled=start.disabled=end.disabled=true
 note.textContent='Loading USGS observations…'
 try{
 const response=await fetch(url,{signal:AbortSignal.timeout(30000)})
 if(!response.ok)throw Error('USGS request failed ('+response.status+').')
 const rows=seriesFrom(await response.json(),isH)
 apply(rows,'USGS API · '+rows.length+' observations over '+days+' requested days')
 }catch(e){note.textContent=old+' Previous data retained. '+e.message}
 finally{load.disabled=reset.disabled=start.disabled=end.disabled=false}
 }
 describe(prefix,isH?h:q,'Bundled example')
 }
 function panel(name){
 for(const btn of $('hnav').children){const on=btn.dataset.panel===name;btn.setAttribute('aria-pressed',on);$(btn.dataset.panel).hidden=!on}
 }
 for(const b of $('hnav').children)b.onclick=()=>panel(b.dataset.panel)
 function open(){
 $('regional').hidden=true;$('regionalBtn').setAttribute('aria-pressed',false)
 $('hydrology').hidden=false;$('mapview').hidden=$('sections').hidden=true
 for(const id of ['maps','sectionsBtn','hydroBtn'])$(id).setAttribute('aria-pressed',id==='hydroBtn')
 render();window.scrollTo(0,0)
 }
 $('hydroBtn').onclick=open
 $('toHydro').onclick=()=>{open();panel('ratingPanel')}
 $('backBank').onclick=()=>{$('maps').click();$(candidate?'bank':'retrieve').scrollIntoView({block:'center'})}
 window.addEventListener('displayunits',()=>{if(!$('hydrology').hidden)render()})
 window.addEventListener('scenariochange',e=>{
 const next=e.detail?nearestCandidate(e.detail):null
 if(!next||next.id!==candidate?.id)$('assume').checked=false
 candidate=next
 if(!$('hydrology').hidden)compare()
 })
}
initHydrology()
