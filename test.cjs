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