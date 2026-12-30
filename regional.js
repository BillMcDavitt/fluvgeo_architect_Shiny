// RegionalCurve 2026.12.11, CC0. Coefficients in US customary units.
const regionalModels=[
 {
  "name": "MA",
  "ref": "Bent & Waite (2013)",
  "n": 33,
  "limits": [
   0.6,
   329
  ],
  "dims": {
   "width": [
    15.0418,
    0.4038,
    0.88
   ],
   "depth": [
    0.9502,
    0.296,
    0.82
   ],
   "area": [
    14.1156,
    0.7026,
    0.91
   ],
   "discharge": [
    37.1364,
    0.7996,
    0.77
   ]
  }
 },
 {
  "name": "Northeast - Appalachian Plateau, New England, Piedmont, Valley and Ridge",
  "ref": "Bent & Waite (2013)",
  "n": 334,
  "limits": [
   0.1,
   396
  ],
  "dims": {
   "width": [
    15.1988,
    0.419,
    0.86
   ],
   "depth": [
    1.0377,
    0.2989,
    0.8
   ],
   "area": [
    15.5826,
    0.7198,
    0.92
   ],
   "discharge": [
    49.4778,
    0.8206,
    0.88
   ]
  }
 },
 {
  "name": "New England",
  "ref": "Faustini et al (2009)",
  "n": 45,
  "limits": [
   1,
   250
  ],
  "dims": {
   "width": [
    13.02,
    0.37,
    0.6
   ]
  }
 }
]
const sqKm=2.589988110336
function rhg(model,key,area){
 const pair=model.dims[key],[lo,hi]=model.limits
 if(!pair||!Number.isFinite(area)||area<lo||area>hi)return null
 return pair[0]*area**pair[1]
}
function departure(local,regional){
 return Number.isFinite(local)&&regional>0?100*(local/regional-1):null
}
function regionalFlow(q,peaks,rating){
 if(!Number.isFinite(q))return null
 const count=peaks.filter(r=>r[1]>=q).length
 return {count,stage:interpolate(rating.map(([h,v])=>[v,h]),q),two:interpolate(ranks(peaks),.5)}
}
function initRegional(){
 const models=regionalModels,names=['Massachusetts','Northeast','New England'],colors=['#04675d','#964300','#5443a3']
 const labels={width:'Width',depth:'Mean depth',area:'Area',discharge:'Discharge'},keys=Object.keys(labels)
 const powers={width:1,depth:1,area:2,discharge:3}
 const {rating,peaks}=ipswichRecords
 let area=125,site=null,sections=[],csv=[]
 const metric=()=>unitName()==='m'
 const areaScale=()=>metric()?sqKm:1
 const au=()=>metric()?'km²':'mi²'
 const unit=k=>unitName()+['','','²','³/s'][powers[k]]
 const convert=(n,k)=>Number.isFinite(n)?n*(metric()?.3048:1)**powers[k]:null
 const fmt=(n,d=2)=>Number.isFinite(n)?n.toLocaleString('en-US',{maximumFractionDigits:d}):'—'
 const diff=(v,r)=>{const d=departure(v,r);return d===null?'—':(d>0?'+':'')+fmt(d,1)+'%'}
 function plot(k,idx){
 const shown=models.filter(m=>m.dims[k])
 const minX=Math.min(...shown.map(m=>m.limits[0])),maxX=Math.max(...shown.map(m=>m.limits[1]))
 const minY=Math.min(...shown.map(m=>rhg(m,k,m.limits[0]))),maxY=Math.max(...shown.map(m=>rhg(m,k,m.limits[1])))
 const X=x=>76+758*Math.log(x/minX)/Math.log(maxX/minX),Y=y=>266-218*Math.log(y/minY)/Math.log(maxY/minY)
 let s='<g font-size="14" fill="#234749"><text x="12" y="22">'+labels[k]+' ('+unit(k)+')</text>'
 for(let i=0;i<=5;i++){
 const x=minX*(maxX/minX)**(i/5),y=minY*(maxY/minY)**(i/5)
 s+='<path d="M76 '+Y(y)+'H834 M'+X(x)+' 48V266" stroke="#d9e4df"/><text x="68" y="'+(Y(y)+5)+'" text-anchor="end">'+fmt(convert(y,k))+'</text><text x="'+X(x)+'" y="289" text-anchor="middle">'+fmt(x*areaScale())+'</text>'
 }
 if(area>=minX&&area<=maxX)s+='<path stroke="#20343b" stroke-dasharray="5 4" d="M'+X(area)+' 40V266"/>'
 models.forEach((m,i)=>{
 if(!m.dims[k])return
 const [a,b]=m.limits,v=rhg(m,k,area)
 s+='<path stroke="'+colors[i]+'" stroke-width="'+(idx===i?4:2)+'" d="M'+X(a)+' '+Y(rhg(m,k,a))+'L'+X(b)+' '+Y(rhg(m,k,b))+'"/>'
 if(v!==null)s+='<circle cx="'+X(area)+'" cy="'+Y(v)+'" r="6" fill="'+colors[i]+'" stroke="white"/>'
 })
 $('rcPlot').innerHTML=s+'<text x="455" y="320" text-anchor="middle">Drainage area ('+au()+') · log scales</text></g>'
 $('rcPlot').setAttribute('aria-label',labels[k]+' by drainage area. Values in the table below.')
 $('rcLegend').innerHTML=models.map((m,i)=>m.dims[k]?'<b style="color:'+colors[i]+'">━ '+names[i]+'</b>':'').join('')
 const [a,b,r2]=models[idx].dims[k]
 $('rcEquation').textContent=names[idx]+' · '+labels[k]+' = '+a+' × A^'+b+' · R² '+r2+'. Input A in mi², output in '+({width:'ft',depth:'ft',area:'ft²',discharge:'ft³/s'})[k]+'. Display values are converted after calculation.'
 }
 function render(){
 const idx=$('rcModel').selectedIndex,m=models[idx],isSite=area===125
 $('rcUnits').textContent='Drainage area ('+au()+')'
 for(const option of $('rcDim').options)option.disabled=!m.dims[option.value]
 if(!m.dims[$('rcDim').value])$('rcDim').value='width'
 const q=rhg(m,'discharge',area),valid=rhg(m,'width',area)!==null
 const range=m.limits.map(n=>fmt(n*areaScale(),3)).join('–')+' '+au()
 $('rcRange').textContent=(!valid?'Outside range. No estimate for this model. ':isSite?'Ipswich · ':'Custom basin · Ipswich comparisons paused. ')+m.ref+' · '+m.n+' sites · '+range
 $('rcCards').innerHTML=keys.map(k=>'<div>'+labels[k]+' ('+unit(k)+')<strong>'+fmt(convert(rhg(m,k,area),k))+'</strong></div>').join('')
 plot($('rcDim').value,idx)
 $('rcHead').innerHTML='<tr><th>Model</th>'+keys.map(k=>'<th>'+labels[k]+' ('+unit(k)+')</th>').join('')+'</tr>'
 $('rcModels').innerHTML=models.map((mod,i)=>'<tr class="'+(i===idx?'current':'')+'"><td>'+names[i]+'</td>'+keys.map(k=>'<td>'+fmt(convert(rhg(mod,k,area),k))+'</td>').join('')+'</tr>').join('')
 $('rcLocal').hidden=!isSite
 if(!isSite)return
 const assumed=$('assume').checked&&site?.width&&Number.isFinite(readGageZero())
 const rated=assumed?interpolate(rating,site.level/.3048-readGageZero()):null
 $('rcScenario').textContent=site?site.id+' · '+dist(site.distance)+' from gage · '+site.status+' · trial height '+dist(site.level-site.base)+' above the fitted trend.':'For terrain results, use Get terrain in the Ipswich example. Regional estimates and peak comparisons are available now.'
 $('rcBank').textContent=site?'Adjust bankfull scenario':'Open Ipswich study area'
 csv=[['model','basin_mi2','measure','unit','regional','section','near_gage','section_difference_pct','reach_median','median_difference_pct','valid_sections','height_above_trend_m','assumed_zero_ft','empirical_2yr_flow','rating_stage_'+unitName()]]
 const info=regionalFlow(q,peaks,rating)
 $('rcComparison').innerHTML=keys.map(k=>{
 const prop=k==='depth'?'mean':k,reg=convert(rhg(m,k,area),k),flow=k==='discharge'
 const local=flow?convert(rated,k):Number.isFinite(site?.[prop])?site[prop]*factor()**powers[k]:null
 const values=site&&!flow?sections.map(t=>t[prop]).filter(Number.isFinite):[]
 const med=values.length?median(values)*factor()**powers[k]:null
 csv.push([names[idx],area,k,unit(k),reg,site?.id,local,departure(local,reg),med,departure(med,reg),flow?null:values.length,site?site.level-site.base:null,assumed?readGageZero():null,flow&&info?convert(info.two,k):null,flow&&info?convert(info.stage,'depth'):null])
 return '<tr><td>'+labels[k]+' ('+unit(k)+')</td><td>'+fmt(reg)+'</td><td>'+fmt(local)+'</td><td>'+diff(local,reg)+'</td><td>'+fmt(med)+'</td><td>'+diff(med,reg)+'</td><td>'+(flow?'—':values.length)+'</td></tr>'
 }).join('')
 $('rcFlow').textContent=info?'The '+names[idx]+' estimate of '+fmt(convert(q,'discharge'))+' '+unit('discharge')+' was equaled or exceeded by '+info.count+' of '+peaks.length+' annual peaks (1931–2025). The empirical 2-year peak is '+fmt(convert(info.two,'discharge'))+' '+unit('discharge')+'. Its recurrence interval is not a definition of bankfull.':'This model has no discharge equation. Select Massachusetts or Northeast for peak comparisons.'
 $('rcRating').textContent=(info&&info.stage!==null?'Regional discharge corresponds to '+fmt(convert(info.stage,'depth'))+' '+unitName()+' of stage on provisional USGS rating 35. ':'')+(assumed?'Near-gage discharge uses an assumed zero of '+dist(readGageZero()*.3048)+' NAVD88. '+(rated===null?'Stage outside the rating.':''):'Near-gage discharge requires a section with both bank crossings and an explicit gage-zero assumption in Rating & bankfull.')
 }
 function input(){ $('rcArea').value=Number.isFinite(area)?+(area*areaScale()).toFixed(6):'' }
 $('rcArea').oninput=e=>{area=e.target.valueAsNumber/areaScale();if(Math.abs(area-125)<1e-6)area=125;render()}
 $('rcReset').onclick=()=>{area=125;input();render()}
 $('rcModel').onchange=$('rcDim').onchange=render
 $('rcBank').onclick=()=>{$('maps').click();$(site?'bank':'retrieve').scrollIntoView({block:'center'})}
 $('rcHydro').onclick=()=>$('toHydro').click()
 $('rcExport').onclick=()=>{
 const a=document.createElement('a')
 a.download='Ipswich-01102000-'+names[$('rcModel').selectedIndex].replaceAll(' ','-')+'-'+unitName()+'.csv'
 a.href=URL.createObjectURL(new Blob([csv.map(r=>r.join(',')).join('\n')],{type:'text/csv;charset=utf-8'}))
 a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
 }
 $('regionalBtn').onclick=()=>{
 for(const id of ['mapview','sections','hydrology'])$(id).hidden=true
 for(const id of ['maps','sectionsBtn','hydroBtn'])$(id).setAttribute('aria-pressed',false)
 $('regionalBtn').setAttribute('aria-pressed',true);$('regional').hidden=false;input();render();window.scrollTo(0,0)
 }
 $('rcJump').onclick=()=>$('regionalBtn').click()
 window.addEventListener('scenariochange',e=>{sections=e.detail||[];site=nearestCandidate(sections);if(!$('regional').hidden)render()})
 window.addEventListener('displayunits',()=>{input();if(!$('regional').hidden)render()})
}
initRegional()
