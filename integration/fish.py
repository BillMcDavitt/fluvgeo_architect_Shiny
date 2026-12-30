"""Two-level habitat and potential isolation screening over fixed Ipswich terrain."""
import sys
from pathlib import Path
from functools import lru_cache
import numpy as np
import rasterio
from rasterio.transform import from_origin
from riverarchitect import sharc, raster
from floodplain import classify
from restoration import save

@lru_cache(None)
def curves(stage):
    fish=sharc.FishDatabase()
    # The pinned Fish.xlsx cell C1 specifies US customary units.
    return [fish.curve("Rainbow / Steelhead Trout",stage,k) for k in ("h","u")]

def assess(z,seed,high,low,minimum,stage,speed):
    if not (0<minimum and 0<=low<high and stage in ("fry","juvenile","adult")):
        raise ValueError("Invalid recession or life stage")
    first,_=classify(z,seed,high-minimum)
    last,_=classify(z,seed,low-minimum)
    if not first.any() or not last.any():
        raise ValueError("No passable centerline at one or both levels")
    dh,du=curves(stage)
    def score(level,access):
        hsi=sharc.apply_curve((level-z)/.3048,dh)
        if speed>=0:
            u=sharc.apply_curve(np.array([speed/.3048]),du)[0]
            hsi=np.sqrt(hsi*u)
        return np.where(access,hsi,0).astype("float32")
    a,b=score(high,first),score(low,last)
    detached=first & ~last & (z<=low-minimum)
    shallow=first & (z>low-minimum) & (z<low)
    dry=first & (z>=low)
    assert not (last & ~first).any()
    assert np.array_equal(first,last|detached|shallow|dry)
    _,pools=raster.label_regions(detached,connectivity=4)
    classes=np.select([last,detached,shallow,dry,np.isfinite(z)],[1,2,3,4,0],-1).astype('int16')
    return a,b,classes,pools

def run(root,i,high,low,minimum,stage,speed,out=None,edited=False):
    with np.load(root/f"reach{i}.npz") as d:
        z,seed,step=d["z"],d["target"],int(d["step"])
        transform=from_origin(float(d["west"]),float(d["north"]),step,step)
    if edited:
        with rasterio.open(out/"change.tif") as src:
            assert src.transform==transform and src.shape==z.shape and src.crs.to_epsg()==26919
            delta=src.read(1,masked=True).filled(np.nan)
            assert np.array_equal(np.isfinite(delta),np.isfinite(z))
            z+=delta
    a,b,c,n=assess(z,seed,high,low,minimum,stage,speed)
    ha=step*step/10000
    area=lambda mask: float(mask.sum(dtype=np.float64)*ha)
    row=dict(reach=i,grid_m=step,terrain="graded" if edited else "existing",
             curve="Rainbow / Steelhead Trout",stage=stage,upper_m=high,lower_m=low,
             passage_m=minimum,speed_ms=speed if speed>=0 else "depth only",
             upper_access_ha=area(c>0),lower_access_ha=area(c==1),
             upper_weighted_ha=area(a),lower_weighted_ha=area(b),
             isolated_ha=area(c==2),isolated_pools=n,shallow_ha=area(c==3),dry_ha=area(c==4),
             isolated_upper_weighted_ha=area(a[c==2]))
    if out:
        with rasterio.open(out/"fish.tif","w",driver="GTiff",height=z.shape[0],width=z.shape[1],
             count=3,dtype="float32",crs="EPSG:26919",transform=transform,nodata=-9999,compress="deflate") as dst:
            for k,(grid,name) in enumerate([(a,"Upper accessible HSI"),(b,"Lower accessible HSI"),(c,"Recession class")],1):
                dst.write(np.where(c<0,-9999,grid).astype("float32"),k)
                dst.set_band_description(k,name)
        stride=max(1,int(np.ceil(max(z.shape)/600)))
        for grid,name in [(a,"upper"),(b,"lower"),(c,"risk")]:
            np.savetxt(out/(name+".txt"),np.where(c<0,-1,grid)[::stride,::stride],fmt="%.4g")
    return row

if __name__=="__main__":
    root=Path(sys.argv[1])
    if len(sys.argv)==2:
        z=np.array([[0.,.6,0.,.45,.8,np.nan]])
        seed=np.array([[1,0,0,0,0,0]],dtype=bool)
        a,b,c,n=assess(z,seed,1,.5,.1,"fry",-1)
        assert c.tolist()==[[1,4,2,3,4,-1]] and n==1
        assert np.isclose(sharc.apply_curve(np.array([.1524/.3048]),curves("fry")[0])[0],1)
        rows=[run(root,i,1,.5,.1,"juvenile",-1) for i in range(1,21)]
        save(root/"fish-screen.csv",rows)
        print("20 recession checks passed")
    else:
        out=Path(sys.argv[2])
        i,hi,lo,m,stage,speed=sys.argv[3:]
        args=(root,int(i),float(hi),float(lo),float(m),stage,float(speed),out)
        rows=[run(*args)]
        if (out/"change.tif").exists():rows.append(run(*args,edited=True))
        save(out/"fish.csv",rows)
