"""Screen a fixed trial surface before and after signed terrain edits."""
import sys,csv
from pathlib import Path
import numpy as np
from scipy import ndimage as ndi
import rasterio
from rasterio.transform import from_origin
from riverarchitect import volume
from floodplain import classify

def automatic(z,wet,iso,h,step,width):
    mask=np.zeros_like(wet)
    # Largest isolated patch that joins the seeded component at twice the rise.
    higher,_=classify(z,wet,2*h)
    labels,n=ndi.label(iso & higher)
    if not n or not wet.any():return mask
    label=np.argmax(np.bincount(labels.ravel())[1:])+1
    distance,indices=ndi.distance_transform_edt(~wet,return_indices=True)
    distance[labels!=label]=np.inf
    a=np.unravel_index(distance.argmin(),z.shape)
    b=indices[:,a[0],a[1]]
    length=distance[a]*step
    if length>200:return mask
    line=np.rint(np.linspace(a,b,4*int(np.ceil(length/step))+1)).astype(int)
    if not np.isfinite(z[tuple(line.T)]).all():return mask
    mask[tuple(line.T)]=True
    # Include side neighbors along a diagonal path.
    return ndi.distance_transform_edt(~mask)*step<=width/2

def rectangle(shape,coords):
    m=np.zeros(shape,dtype=bool)
    if coords[0]<0:return m
    stride=max(1,int(np.ceil(max(shape)/700)))
    rows,cols=[(x-1)//stride for x in shape]
    a,b,c,d=coords
    r0,r1=sorted([round((1-y)*rows*stride) for y in (c,d)])
    c0,c1=sorted([round(x*cols*stride) for x in (a,b)])
    m[r0:r1+1,c0:c1+1]=True
    return m

def volumes(delta,step):
    r,c=np.where(np.isfinite(delta)&(delta!=0))
    if not len(r):return 0.,0.
    data=delta[max(0,r.min()-1):r.max()+2,max(0,c.min()-1):c.max()+2]
    return tuple(float(volume.surface_volume(data,step,step,plane=0,reference=ref)["volume"])
                 for ref in ("BELOW","ABOVE"))

def study(root,i,h,depth,width,fill,box=None,bank=None,out=None):
    with np.load(root/f"reach{i}.npz") as data:
        z,seed,step=data["z"],data["target"],int(data["step"])
        west,north=float(data["west"]),float(data["north"])
    wet,iso=classify(z,seed,h)
    valid=np.isfinite(z)
    cut=automatic(z,wet,iso,h,step,width) if box is None else rectangle(z.shape,box)
    place=rectangle(z.shape,bank) if bank is not None else np.zeros_like(wet)
    cut &= valid & ~seed
    place &= valid & ~seed
    if (cut & place).any():raise ValueError("Overlapping edits")
    delta=np.zeros_like(z)
    delta[~valid]=np.nan
    delta[cut]=-np.minimum(depth,np.maximum(0,z[cut]-h+.05)) if box is None else -depth
    delta[place]=fill
    after,_=classify(z+delta,seed,h)
    gain=after & ~wet
    loss=wet & ~after
    ha=step**2/10000
    excavation,placed=volumes(delta,step)
    result=dict(reach=i,rise_m=h,cell_m=step,cut_limit_m=depth,auto_width_m=width if box is None else 0,
       fill_height_m=fill,cut_m3=excavation,fill_m3=placed,net_fill_m3=placed-excavation,
       before_ha=wet.sum()*ha,after_ha=after.sum()*ha,gained_ha=gain.sum()*ha,
       lost_ha=loss.sum()*ha,net_ha=(gain.sum()-loss.sum())*ha,
       reconnected_ha=(gain&iso).sum()*ha,cut_cells=(delta<0).sum(),fill_cells=(delta>0).sum())
    assert abs(result["after_ha"]-result["before_ha"]-result["net_ha"])<1e-6
    if out:
        with rasterio.open(out/"change.tif","w",driver="GTiff",width=z.shape[1],height=z.shape[0],
              count=1,dtype="float32",crs="EPSG:26919",transform=from_origin(west,north,step,step),
              nodata=-9999,compress="deflate") as dst:
            dst.write(np.where(valid,delta,-9999).astype("float32"),1)
        grid=np.select([delta<0,delta>0,gain,loss,after,iso,valid],[5,6,3,4,2,7,1],0)
        stride=max(1,int(np.ceil(max(z.shape)/700)))
        # Preserve narrow edit marks in the preview.
        preview=grid[::stride,::stride].copy()
        y,x=np.where((delta<0)|(delta>0))
        preview[y//stride,x//stride]=grid[y,x]
        np.savetxt(out/"map.txt",preview,fmt="%d")
    return result

def save(path,rows):
    with path.open("w",newline="") as f:
        w=csv.DictWriter(f,fieldnames=rows[0].keys())
        w.writeheader()
        w.writerows(rows)

if __name__=="__main__":
    root=Path(sys.argv[1])
    if len(sys.argv)==2:
        assert volumes(np.ones((3,3)),10)==(0.,400.)
        assert volumes(-np.ones((3,3)),10)==(400.,0.)
        rows=[study(root,i,.5,.5,20,0) for i in range(1,21)]
        assert all(r["lost_ha"]==0 and r["fill_m3"]==0 for r in rows)
        save(root/"screening.csv",rows)
        print("20 restoration trials passed")
    else:
        out=Path(sys.argv[2])
        i,h,d,w,f,auto,*coords=map(float,sys.argv[3:])
        result=study(root,int(i),h,d,w,f,None if auto else coords[:4],coords[4:],out)
        save(out/"results.csv",[result])
