const assert=require('node:assert/strict')
const js=require('fs').readFileSync('index.html','utf8').split('<script>')[1].split('</script>')[0]
new Function(js)
const {parse,integrate,work,scaleFor}=new Function(js.split('const $=')[0]+';return {parse,integrate,work,scaleFor}')()
assert.deepEqual(integrate([[0,2],[2,0],[4,2]],r=>1-r[1]),{width:2,area:1})
assert.deepEqual(integrate([[0,1],[3,1]],r=>3-r[1]),{width:3,area:6})
assert.deepEqual(work([[0,0,-1],[2,0,1]],10),[5,5,0,10])
assert.throws(()=>parse('station,elevation\n1,2\n1,0'))
assert.throws(()=>parse('station,elevation\n1,2\n2,'))
console.log('Five checks passed')
for(const [range,step] of [[8,.1],[10,.1],[11,.5],[50,.5],[51,1],[.2,.01]])assert.equal(scaleFor(0,range).step,step)
console.log("Six slider checks passed")
const {inside,shade,encodeDEM}=new Function(require('fs').readFileSync('terrain.js','utf8')+';return {inside,shade,encodeDEM}')()
const triangle=[[0,0],[4,0],[0,4],[0,0]]
assert(inside(1,1,triangle))
assert(!inside(3,3,triangle))
assert.equal(shade(Array(9).fill(1),4,3,1,1),.707107)
for(const epsg of [26919,4269]){
 const v=new DataView(encodeDEM({w:2,h:1,left:100,top:200,dx:1,dy:1,epsg,z:[1.25,-9999]}))
 assert.equal(v.getUint16(336+15*2,true),epsg)
 assert.equal(v.getFloat32(512,true),1.25)
 assert.equal(v.getFloat32(516,true),-9999)
}
console.log('Polygon, hillshade and GeoTIFF checks passed')
const extract=new Function(require('fs').readFileSync('profiles.js','utf8')+';return extractProfiles')()
const grid={w:100,h:50,dx:1,dy:1,left:0,top:50,epsg:26919,tr:{forward:p=>p,inverse:p=>p},z:Float32Array.from({length:5000},(_,i)=>i)}
const reach={type:'LineString',coordinates:[[-10,25],[110,25]]}
const out=extract(grid,reach,20,20)
assert.equal(out.long.length,100)
assert.equal(out.sections.length,5)
assert.deepEqual(out.sections[1].samples[0].ll,[20,15])
assert.equal(out.sections[1].samples[10].z,2520)
assert.equal(extract(grid,reach,20,20,true).long[0].ll[0],99)
assert.equal(extract(grid,reach,20,80).sections[0].samples[0].z,null)
assert.throws(()=>extract(grid,reach,0,20))
grid.z[2520]=-9999
assert.equal(extract(grid,reach,10,20).long[0].ll[0],21)
console.log('Profile sampling, perpendicular orientation, reversal and NoData checks passed')
const {fitTrend,assess,median}=new Function(require('fs').readFileSync('bankfull.js','utf8')+';return {fitTrend,assess,median}')()
const slope=fitTrend([{s:0,z:10},{s:1,z:9},{s:2,z:8}])
assert.equal(slope.at(1),9)
const valley={s:1,samples:[3,2,0,2,3].map((z,i)=>({s:i-2,z:9+z}))}
const bf=assess(valley,slope,1)
assert.deepEqual([bf.width,bf.area,bf.mean,bf.max,bf.wd,bf.fp,bf.er],[1,.5,.5,1,2,2,2])
assert.equal(assess(valley,slope,1.8).status,'Flood width truncated')
assert.equal(assess(valley,slope,4).status,'Bank outside section')
assert.equal(assess(valley,slope,0).status,'Center above stage')
valley.samples[0].z=null
assert.equal(assess(valley,slope,1).status,'Missing terrain')
assert.equal(median([2,8,undefined,5,3]),4)
console.log('Trend, bankfull geometry, flood width, exclusions and medians passed')

const {daily,stage,peaks,rating}=new Function(require('fs').readFileSync('ipswich.js','utf8')+';return ipswichRecords')()
const {ranks,interpolate,nearestCandidate,seriesFrom}=new Function(require('fs').readFileSync('hydrology.js','utf8').split('function initHydrology')[0]+';return {ranks,interpolate,nearestCandidate,seriesFrom}')()
assert.deepEqual([daily.length,stage.length,peaks.length,rating.length],[3653,2976,95,871])
assert.equal(daily.filter(r=>r[1]===0).length,8)
assert.equal(daily.filter(r=>r[2]).length,111)
assert.equal(interpolate(ranks(daily),.5),146)
assert.equal(Math.max(...stage.map(r=>r[1])),6.57)
assert.deepEqual(ranks(peaks)[0],[1/96,4600,'2006-05-16'])
assert.equal(interpolate(ranks(peaks),.5),1120)
assert.equal(interpolate(ranks(peaks),.01),null)
assert.equal(interpolate(rating,5),836.69)
assert.equal(interpolate(rating,11),null)
assert.equal(interpolate([[1,2],[3,4]],2),3)
assert.equal(nearestCandidate([{center:[0,0]}]),null)
assert.equal(nearestCandidate([{center:[-70.893661,42.659817]}]).distance,0)
assert.throws(()=>seriesFrom({features:[],links:[{rel:'next'}]},false))
assert.throws(()=>seriesFrom({features:[{properties:{monitoring_location_id:'OTHER'}}]},true))
console.log('Ipswich series, frequency, rating and station matching passed')

const {regionalModels,rhg,departure,regionalFlow}=new Function('interpolate','ranks',require('fs').readFileSync('regional.js','utf8').split('function initRegional')[0]+';return {regionalModels,rhg,departure,regionalFlow}')(interpolate,ranks)
for(const [i,target] of [[0,[105.69,3.97,419.75,1763.96]],[1,[114.93,4.39,503.5,2600.97]],[2,[77.71,null,null,null]]]){
 const got=['width','depth','area','discharge'].map(k=>rhg(regionalModels[i],k,125))
 assert.deepEqual(got.map(v=>v===null?null:+v.toFixed(2)),target)
}
assert.equal(rhg(regionalModels[0],'width',330),null)
assert.equal(rhg(regionalModels[0],'area',.59),null)
assert.equal(departure(null,1),null)
assert.equal(departure(125,100),25)
assert.equal(departure(125*.3048,100*.3048),25)
const info=regionalFlow(rhg(regionalModels[0],'discharge',125),peaks,rating)
assert.equal(info.two,1120)
assert(Math.abs(interpolate(rating,info.stage)-1763.9612779323609)<1e-7)
console.log('Regional dimensions, basin limits, departures and inverse rating passed')

const {trialGrid,sweepSection,sweepReach,hydroTrial}=new Function('assess','fitTrend','median','interpolate',require('fs').readFileSync('sensitivity.js','utf8').split('function sensitivityPlot')[0]+';return {trialGrid,sweepSection,sweepReach,hydroTrial}')(assess,fitTrend,median,interpolate)
const heights=trialGrid(.1,2,.05)
assert.equal(heights.length,39)
assert.equal(heights.at(-1),2)
assert.throws(()=>trialGrid(.1,2,0))
assert.throws(()=>trialGrid(.1,2,.001))
const vShape={id:'V',s:0,samples:[3,2,0,2,3].map((z,i)=>({z,s:i-2}))}
const levels=sweepSection(vShape,{at:()=>0},heights,{width:1,area:.5,mean:.5})
assert.equal(levels.rows[levels.match].h,1)
assert.equal(levels.rows[levels.match].error,0)
assert.equal(levels.peak,-1)
assert(Math.abs(levels.rows[10].rate-1)<1e-8)
const pocket={id:'P',s:1,samples:[3,.3,1.02,.6,0,.75,1.5,2.25,3].map((z,i)=>({s:i-4,z}))}
const demo=sweepReach({long:[{s:0,z:0},{s:1,z:0}],sections:[vShape,valley,pocket]},heights,null)
assert.equal(demo.summary[10].widthCount,2)
assert(demo.series[2].rows.some(r=>r.connection))
assert.equal(demo.series[1].match,-1)
assert.deepEqual(hydroTrial({width:1,level:2},null,{rating,peaks}),{})
assert.equal(hydroTrial({width:1,level:5*.3048},0,{rating,peaks}).q,836.69)
console.log('Sensitivity limits, geometry, low-area connections, medians and gage checks passed')

const {relativeGrid,floodGrid}=new Function('fitTrend','ND',require('fs').readFileSync('rem.js','utf8')+';return {relativeGrid,floodGrid}')(fitTrend,-9999)
const grid09=relativeGrid({w:3,h:2,dx:1,dy:1,left:0,top:2,tr:{forward:x=>x},z:[10,9,12,-9999,11,9]},[{ll:[.5,1.5],s:0,z:10},{ll:[1.5,1.5],s:1,z:9}])
assert.deepEqual([...grid09.z],[0,0,3,-9999,2,0])
assert.equal(floodGrid(grid09,0).n,2)
assert.equal(floodGrid(grid09,0).low,3)
assert.equal(floodGrid(grid09,2).n,4)
console.log('REM slope, mask, diagonal isolation and reconnection passed')

const {remStation,remRating}=new Function('fitTrend','interpolate',require('fs').readFileSync('rem.js','utf8')+';return {remStation,remRating}')(fitTrend,interpolate)
const stations=[{ll:[-70.893661,42.659817],s:0,z:7},{ll:[-70.894,42.659817],s:30,z:6}]
assert.equal(remStation(stations).base,7)
assert.equal(remStation(stations.map(p=>({...p,ll:[0,0]}))),null)
for(const [stage,q] of [[5,836.69],[6.57,1620.25],[10.7,4700],[11,null]]){
 const offset=(19.83+stage)*.3048-7
 assert.deepEqual(remRating(7,19.83,offset,rating),{stage,q})
 if(q!==null)assert.equal(interpolate(rating.map(([h,v])=>[v,h]),q),stage)
}
console.log('Ipswich REM station distance, datum, stage, flow and rating limits passed')

const {ipswichLatest,recentReading}=new Function(require('fs').readFileSync('rem.js','utf8')+';return {ipswichLatest,recentReading}')()
const now11=Date.parse('2026-12-30T13:19Z')
const obs11=(value,extra={})=>({properties:{monitoring_location_id:'USGS-01102000',statistic_id:'00011',parameter_code:'00065',unit_of_measure:'ft',time:'2026-12-30T13:00Z',value,...extra}})
const report11=ipswichLatest({features:[obs11('6.81'),obs11('1740',{parameter_code:'00060',unit_of_measure:'ft^3/s',time:'2026-12-30T10:00Z'}),obs11(5,{time:'2026-12-30T12:00Z'})]},now11)
assert.equal(report11.stage.value,6.81)
assert.equal(report11.flow.value,1740)
assert(recentReading(report11.stage,now11))
assert(!recentReading(report11.flow,now11))
assert.equal(ipswichLatest({features:[obs11(null),obs11('Ice'),obs11(''),obs11(-999999),obs11(7,{unit_of_measure:'m'}),obs11(6,{monitoring_location_id:'other'}),obs11(8,{time:'2027-01-01T00:00Z'})]},now11).stage,null)
console.log('Live record selection, units, timing, station and missing values passed')

const nextFloodFrame=new Function(require('fs').readFileSync('rem.js','utf8')+';return nextFloodFrame')()
const crest=stage.reduce((k,r,i)=>r[1]>stage[k][1]?i:k,0)
assert.deepEqual(stage[crest].slice(0,2),['2024-01-14T13:45',6.57])
assert(stage.every(([t],i)=>Date.parse(t+'Z')===Date.UTC(2024,0,1)+i*900000))
for(const step of [1,4,12,24]){
 const frames=[0]
 while(frames.at(-1)<stage.length-1){
  const i=frames.at(-1),j=nextFloodFrame(i,step,crest,stage.length-1)
  assert(j>i&&j<=i+step)
  frames.push(j)
 }
 assert(frames.includes(crest))
 assert.equal(frames.at(-1),2975)
}
console.log('January event continuity, peak inclusion and all playback speeds passed')

const {floodHours,floodDepth}=new Function('ND',require('fs').readFileSync('rem.js','utf8')+';return {floodHours,floodDepth}')(-9999)
const basin13={w:4,z:new Float32Array([0,2,-1,-9999,1,3,0,0]),seeds:[0]}
const levels13=[0,2.5,1.5,2.5,3,0]
assert.deepEqual([...floodHours(basin13,levels13)],[1.5,.75,.75,-9999,1,.25,.75,.75])
assert.deepEqual([...floodDepth(basin13,floodGrid(basin13,1.5).wet,1.5)],[1.5,0,0,-9999,.5,0,0,0])
const jan13=stage.map(r=>r[1]-4)
const check13=floodHours(basin13,jan13)
const direct13=new Float32Array(8)
for(const h of jan13)floodGrid(basin13,h).wet.forEach((v,i)=>{if(v===2)direct13[i]+=.25})
direct13[3]=-9999
assert.deepEqual(check13,direct13)
console.log('Depth, duration, barriers, repeated floods and full January series passed')

const {januaryLookup,januaryRaster,connectionClasses}=new Function('ND',require('fs').readFileSync('rem.js','utf8')+';return {januaryLookup,januaryRaster,connectionClasses}')(-9999)
const series14=[5,3,5,5,4,3].map(v=>['',v])
const lookup14=januaryLookup(series14)
assert.deepEqual(lookup14[3],{frequency:50,activation:5,spells:2})
assert.deepEqual(lookup14[6],{frequency:100,activation:3,spells:1})
assert.deepEqual([...januaryRaster(new Float32Array([-9999,0,.75,1.5]),lookup14,'frequency')],[-9999,0,50,100])
assert.deepEqual([...connectionClasses(basin13,floodGrid(basin13,1.5).wet)],[2,0,1,-9999,2,0,1,1])
const jan14=januaryLookup(stage)
for(const h of new Set(stage.map(r=>r[1]))){
 const count=stage.filter(r=>r[1]>=h).length
 assert.equal(jan14[count].activation,h)
 assert.equal(jan14[count].frequency,100*count/stage.length)
}
console.log('Connectivity, repeated levels, separate wet periods and January frequencies passed')

const fsCorridor=require('fs')
const corridor14=JSON.parse(fsCorridor.readFileSync('ipswich-corridor.geojson','utf8')).features
const outline14=corridor14[0].geometry.coordinates[0],river14=corridor14[1].geometry.coordinates
assert.deepEqual(outline14[0],outline14.at(-1))
assert.deepEqual(river14[0],[-70.94779201,42.62526313])
assert.deepEqual(river14.at(-1),[-70.83522105,42.67890679])
assert(fsCorridor.statSync('ipswich-corridor.tif').size>100000)
console.log('Corridor endpoints, boundary closure and terrain asset passed')

{
 const {traceReach,recentGages}=new Function(require('fs').readFileSync('nation.js','utf8')+';return {traceReach,recentGages}')()
 const f=(...coordinates)=>({geometry:{type:'LineString',coordinates}})
 const a=f([-122,45],[-121,45]), b=f([-120,45],[-121,45]), c=f([-118,45],[-117,45])
 const hit=(feature,x)=>({feature,point:[x,45.001]})
 assert.deepEqual(traceReach([a,b],hit(a,-121.5),hit(b,-120.5)),[[-121.5,45],[-121,45],[-120.5,45]])
 assert.deepEqual(traceReach([a],hit(a,-121.25),hit(a,-121.75)),[[-121.25,45],[-121.75,45]])
 assert.equal(traceReach([a,c],hit(a,-121.5),hit(c,-117.5)),null)
 const now=Date.now()
 const obs=(id,h,value='0',parameter_code='00065')=>({geometry:{type:'Point',coordinates:[-122,45]},properties:{monitoring_location_id:id,time:new Date(now-h*3600000).toISOString(),value,parameter_code}})
 const sites=recentGages([obs('USGS-1',48),obs('USGS-1',1),obs('USGS-2',49),obs('USGS-3',2,null),obs('USGS-4',-1),obs('USGS-5',2,'1','00010'),obs('OTHER-1',1)],now)
 assert.equal(sites.size,1)
 assert.equal(sites.get('USGS-1').time,now-3600000)
 console.log('Connected, reversed, disconnected reaches and USGS activity filters passed')
}

{
 const {valleyWidths}=new Function(require('fs').readFileSync('valley.js','utf8')+';return {valleyWidths}')()
 const bank=(low,high=6)=>Array.from({length:100},(_,i)=>i<low?0:high)
 const [left,right]=valleyWidths([bank(8),bank(35)],.002,10)
 assert(left.width<right.width)
 const shelf=[bank(4,3),bank(4,3)]
 assert(valleyWidths(shelf,.0001,10)[0].width>valleyWidths(shelf,.03,10)[0].width)
 assert.equal(valleyWidths([bank(100),bank(100)],0,10)[0].width,1000)
 assert(valleyWidths([[NaN],bank(10)],0,10)[0].missing)
 console.log('Asymmetric valley, slope response, extent limit and missing terrain checks passed')
}

{
 const {rowMask}=new Function(require('fs').readFileSync('terrain.js','utf8')+';return {rowMask}')()
 const ring=[[0,0],[6,0],[6,5],[4,2],[3,5],[1,5],[0,0]]
 for(let j=-2;j<=12;j++){
  const mask=rowMask(j/2,ring,-1,.5,18)
  mask.forEach((v,i)=>assert.equal(Boolean(v),inside(-1+(i+.5)*.5,j/2,ring)))
 }
 console.log('Scanline clipping matches point tests for concave boundaries')
}
