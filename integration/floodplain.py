"""Assign each valid terrain cell to one reach and test side-connected inundation."""
import csv,sys
from pathlib import Path
import numpy as np
from scipy.spatial import cKDTree
from riverarchitect import raster

def prepare_reaches(z,profile,line,dest,summary):
    step=int(profile["transform"].a)
    stations=np.r_[np.arange(0,line.length,10.),line.length]
    xy=np.array([line.interpolate(s).coords[0] for s in stations])
    tree=cKDTree(xy)
    # Pin the reference to the same central cells as the section engine.
    positions=np.array([row[0] for row in summary])
    bases=np.array([row[1]-.5 for row in summary])
    ref=np.interp(stations,positions,bases)
    labels=np.zeros(z.shape,dtype=np.uint8)
    rel=np.full(z.shape,np.nan,dtype=np.float32)
    t=profile["transform"]
    for row in range(0,len(z),100):
        y,x=np.where(np.isfinite(z[row:row+100]))
        if not len(y):continue
        y+=row
        pts=np.column_stack((t.c+(x+.5)*step,t.f-(y+.5)*step))
        k=tree.query(pts)[1]
        labels[y,x]=1+(stations[k]//1000).astype(int)
        rel[y,x]=z[y,x]-ref[k]
    from rasterio.features import rasterize
    river=rasterize([(line,1)],out_shape=z.shape,transform=t,all_touched=True,dtype='uint8')
    from scipy.ndimage import find_objects
    for i,sl in enumerate(find_objects(labels),1):
        own=labels[sl]==i
        np.savez(dest/f"reach{i}.npz",z=np.where(own,rel[sl],np.nan),
                 target=own & (river[sl]>0),step=step,
                 west=t.c+sl[1].start*step,north=t.f-sl[0].start*step)
    assert labels.max()==20 and np.count_nonzero(labels)==np.isfinite(z).sum()

def classify(z,target,h):
    low=z<=h
    if not (target & low).any():
        return np.zeros_like(low),low
    detached,_=raster.disconnected_mask(low,connectivity=4,target=target)
    return low & ~detached,detached

def scenario(path,i,h,preview=False):
    with np.load(path/f"reach{i}.npz") as data:
        z,target,step=data["z"],data["target"],int(data["step"])
    wet,iso=classify(z,target,h)
    high,highiso=classify(z,target,2*h)
    assert not (wet & ~high).any()
    added=high & ~wet
    ha=step**2/10000
    cells=[np.isfinite(z),wet,iso,high,highiso,added,iso & high]
    result=[i,h]+[float(a.sum()*ha) for a in cells]
    if preview:
        grid=np.select([wet,iso & high,added,highiso,np.isfinite(z)],[2,5,3,4,1],0)
        stride=max(1,int(np.ceil(max(z.shape)/700)))
        reduced=grid[::stride,::stride]
        print(*result,*reduced.shape)
        np.savetxt(sys.stdout,reduced,fmt="%d")
    return result

def baseline(path):
    z=np.array([[0.,1.,0.],[np.nan,1.,0.]])
    seed=np.zeros_like(z,dtype=bool);seed[0,0]=True
    assert classify(z,seed,.5)[0].sum()==1 and classify(z,seed,1)[0].sum()==5
    assert not classify(z,~np.isfinite(z),.5)[0].any()
    with (path/"coverage.csv").open("w",newline="") as f:
        w=csv.writer(f)
        w.writerow("reach,rise_m,mapped_ha,connected_ha,isolated_ha,high_connected_ha,high_isolated_ha,added_ha,reconnected_ha".split(","))
        for i in range(1,21):w.writerow(scenario(path,i,.5))

if __name__=="__main__":
    scenario(Path(sys.argv[1]),int(sys.argv[2]),float(sys.argv[3]),True)
