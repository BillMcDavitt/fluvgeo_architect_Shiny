// All source profiles and scenarios stay in metres.
function fitTrend(points){
 const n=points.length,x=points.reduce((a,p)=>a+p.s,0)/n,y=points.reduce((a,p)=>a+p.z,0)/n
 const slope=points.reduce((a,p)=>a+(p.s-x)*(p.z-y),0)/points.reduce((a,p)=>a+(p.s-x)**2,0)
 return {slope,at:s=>y+(s-x)*slope}
}
// Integrate only the channel connected to offset zero. Refuse truncated widths.
function channel(samples,level){
 const mid=(samples.length-1)/2
 if(samples[mid].z>=level)return null
 let area=0,minimum=samples[mid].z
 const edges=[]
 for(const step of [-1,1]){
 let i=mid
 while(samples[i].z<level){
 const a=samples[i],b=samples[i+step]
 if(!b)return null
 minimum=Math.min(minimum,a.z)
 const da=level-a.z,db=level-b.z
 const f=db<0?da/(da-db):1
 area+=Math.abs(b.s-a.s)*f*(da+Math.max(0,db))/2
 if(db<=0){edges.push(a.s+f*(b.s-a.s));break}
 i+=step
 }
 }
 const [left,right]=edges,width=right-left
 return {left,right,width,area,mean:area/width,max:level-minimum,wd:width*width/area}
}
function assess(section,trend,offset){
 const {id,s,samples}=section,base=trend.at(s),level=base+offset,flood=base+2*offset
 const result={id,s,base,level,flood}
 if(samples.some(p=>p.z===null))return {...result,status:'Missing terrain'}
 if(samples[(samples.length-1)/2].z>=level)return {...result,status:'Center above stage'}
 const bf=channel(samples,level)
 if(!bf)return {...result,status:'Bank outside section'}
 const fp=channel(samples,flood)
 return {...result,...bf,fp:fp?.width,er:fp?fp.width/bf.width:undefined,status:fp?'Complete':'Flood width truncated'}
}
function median(list){
 const v=list.filter(Number.isFinite).sort((a,b)=>a-b),i=Math.floor(v.length/2)
 return v.length?(v[i]+v[v.length-1-i])/2:undefined
}

function initBank(select,download){
 let results,index,trend,offset=1,all=[]
 const measures=[['width','Bankfull width',1],['mean','Mean depth',1],['max','Maximum depth',1],['area','Flow area',2],['wd','Width / depth',0],['fp','Flood-prone width',1],['er','Entrenchment ratio',0]]
 const fmt=(v,p=1)=>Number.isFinite(v)?(v*factor()**p).toFixed(2):'—'
 function render(){
 if(!results)return
 window.dispatchEvent(new CustomEvent('sensitivitydata',{detail:{data:results,index,offset,apply:(i,h)=>{select(i);setHeight(h)}}}))
 const u=unitName(),f=factor(),r=all[index],relative=$('relative').checked
 $('bfHeight').value=+Number(offset*f).toFixed(2)
 Object.assign($('bfSlider'),{min:u==="ft"?.1:.05,max:Math.ceil(Math.max(5,offset)*f),step:u==='ft'?.1:.05,value:offset*f})
 $('bfSlope').textContent='Fitted elevation change · '+(trend.slope*100).toFixed(3)+'% in station order'
 const series=results.long.map(p=>({s:p.s,z:p.z-(relative?trend.at(p.s):0)}))
 const y0=relative?0:trend.at(0),y1=relative?0:trend.at(results.total)
 const svgTrend=$('trendPlot')
 profilePlot(svgTrend,series,r.s,[y0,y1,y0+offset,y1+offset])
 const zList=series.map(p=>p.z*f),bottom=Math.min(...zList,y0*f,y1*f)-.1,top=Math.max(...zList,(y0+offset)*f,(y1+offset)*f)+.1
 const Yt=z=>185-152*(z*f-bottom)/(top-bottom)
 svgTrend.innerHTML+='<path d="M65 '+Yt(y0)+'L665 '+Yt(y1)+'" stroke="#556269" stroke-dasharray="5 4" stroke-width="2"/><path d="M65 '+Yt(y0+offset)+'L665 '+Yt(y1+offset)+'" stroke="#066883" stroke-width="2"/>'
 $('bfTitle').textContent=r.id+' · '+fmt(r.s)+' '+u+' along line'
 $('bfBack').disabled=index===0;$('bfForward').disabled=index===all.length-1
 const pts=results.sections[index].samples,z=pts.filter(p=>p.z!==null).map(p=>p.z)
 const lo=Math.min(...z,r.base)-.15,hi=Math.max(...z,r.flood)+.15
 const X=x=>70+590*(x-pts[0].s)/(pts.at(-1).s-pts[0].s),Y=y=>195-164*(y-lo)/(hi-lo)
 let svg='<g fill="#25474d" font-size="14"><text x="8" y="17">'+(relative?'Height above trend':'Elevation')+' ('+u+')</text>'
 for(let j=0;j<=4;j++){
 const v=lo+(hi-lo)*j/4,x=pts[0].s+j*(pts.at(-1).s-pts[0].s)/4
 svg+='<path stroke="#d9e3e1" d="M70 '+Y(v)+'H660"/><text text-anchor="end" x="64" y="'+(Y(v)+5)+'">'+fmt(v-(relative?r.base:0))+'</text><text text-anchor="middle" x="'+X(x)+'" y="221">'+Number((x*f).toFixed(1))+'</text>'
 }
 let path='',pen='M'
 for(const p of pts){if(p.z===null){pen='M';continue}path+=pen+X(p.s)+' '+Y(p.z);pen='L'}
 if(r.width){
 const wet=pts.filter(p=>p.s>r.left&&p.s<r.right).map(p=>X(p.s)+','+Y(p.z)).join(' ')
 svg+='<polygon fill="#a6dce9" points="'+X(r.left)+','+Y(r.level)+' '+wet+' '+X(r.right)+','+Y(r.level)+'"/>'
 }
 $('bfChart').innerHTML=svg+'</g><path d="'+path+'" fill="none" stroke="#453b32" stroke-width="2.5"/><path stroke="#066883" stroke-width="2" d="M70 '+Y(r.level)+'H660"/><path stroke="#a54b16" stroke-width="2" stroke-dasharray="6 4" d="M70 '+Y(r.flood)+'H660"/>'
 const above=r.width&&channel(pts,r.level+.1),below=r.width&&channel(pts,r.level-.1)
 $('bench').textContent=above&&below?'Widening check · Width increases by '+dist(above.width-below.width)+' between '+dist(r.level-.1)+' and '+dist(r.level+.1)+' elevation. Inspect abrupt increases for possible benches.':'Widening check unavailable at this level. Both banks must be present above and below the candidate.'
 $('bfStatus').textContent=r.status+' · Bankfull '+fmt(r.level)+' '+u+' · Flood-prone '+fmt(r.flood)+' '+u+' · Trend '+fmt(r.base)+' '+u+' (absolute elevations)'
 $('bfChart').setAttribute('aria-label',$('bfStatus').textContent)
 $('bfCount').textContent=all.filter(t=>t.width).length+' of '+all.length+' sections have two bank crossings. Medians omit unavailable values.'
 $('bfTable').innerHTML=measures.map(([key,label,p])=>{const vals=all.map(t=>t[key]).filter(Number.isFinite);return '<tr><td>'+label+(p?' ('+u+(p===2?'²':'')+')':'')+'</td><td>'+fmt(r[key],p)+'</td><td>'+fmt(median(vals),p)+'</td><td>'+vals.length+'</td></tr>'}).join('')
 $('bfList').innerHTML=all.map((t,i)=>'<tr><td><button data-idx="'+i+'" aria-pressed="'+(index===i)+'">'+t.id+'</button></td><td>'+fmt(t.width)+'</td><td>'+fmt(t.wd,0)+'</td><td>'+fmt(t.er,0)+'</td><td>'+t.status+'</td></tr>').join('')
 }
 function setHeight(m){
 offset=m;all=results.sections.map(r=>({...assess(r,trend,m),center:r.center}));window.dispatchEvent(new CustomEvent('scenariochange',{detail:all}));render()
 }
 $('bfList').onclick=e=>{if(e.target.dataset.idx!=null)select(+e.target.dataset.idx)}
 $('bfBack').onclick=()=>select(index-1)
 $('bfForward').onclick=()=>select(index+1)
 $('bfReset').onclick=()=>setHeight(1)
 $('bfSlider').oninput=e=>setHeight(Math.max(.001,+e.target.value/factor()))
 $('bfHeight').onchange=e=>{const h=+e.target.value/factor();if(h>0&&h<=100)setHeight(h);else{render();$('bfStatus').textContent='Enter a positive height up to '+fmt(100)+' '+unitName()}}
 $('relative').onchange=render
 $('bfCSV').onclick=()=>{
 const u=unitName(),f=factor()
 const header=['section','distance_'+u,'offset_'+u,'trend_'+u,'bankfull_'+u,'flood_'+u,'width_'+u,'mean_depth_'+u,'max_depth_'+u,'area_'+u+'2','width_depth','flood_width_'+u,'entrenchment','status']
 const rows=all.map(t=>[t.id,t.s*f,offset*f,t.base*f,t.level*f,t.flood*f,...measures.map(([k,l,p])=>Number.isFinite(t[k])?t[k]*f**p:''),t.status].join(','))
 download('bankfull-'+u+'.csv',[header.join(','),...rows].join('\n'))
 }
 const show=(data,i)=>{index=i;if(data!==results){results=data;trend=fitTrend(data.long);setHeight(offset)}else render()}
 show.level=()=>all[index]?.level
 return show
}