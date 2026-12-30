"""Prepare fixed, reproducible transects and River Architect integration probes."""
import csv, json, sys
from pathlib import Path
import numpy as np
from pyproj import Transformer
from shapely.geometry import shape, LineString
from reach import measure
from shapely.ops import transform
from riverarchitect import raster, volume

def connectivity(w, plane):
    valid = np.isfinite(w)
    wet = valid & (w <= plane)
    seed = np.zeros_like(wet)
    mid = len(w)//2
    seed[mid,mid] = True
    if not wet[mid,mid]:
        raise ValueError("Reference cell must be submerged")
    isolated, pools = raster.disconnected_mask(wet, connectivity=4, target=seed)
    _, regions = raster.label_regions(wet, connectivity=4)
    assert regions == pools+1 and not isolated[mid,mid]
    # 0 missing, 1 high ground, 2 connected, 3 isolated
    grid = valid.astype(int)+wet.astype(int)+isolated.astype(int)
    return [int((grid==2).sum()),int(isolated.sum()),int(pools)],grid

def prepare(dem, route, dest):
    dest.mkdir(exist_ok=True, parents=True)
    z, profile = raster.read(str(dem))
    dx, dy = raster.cell_size(profile)
    if profile["crs"].to_epsg() != 26919 or dx != dy or dx not in (1, 10):
        raise ValueError("Expected expanded Ipswich UTM 19N raster at 1 or 10 m")
    geo = json.loads(route.read_text())
    line = transform(Transformer.from_crs(4326, 26919, always_xy=True).transform,
                     shape(geo["features"][1]["geometry"]))
    valid = np.isfinite(z).sum()
    if not (19970 < line.length < 19980 and valid == {10:144514,1:14226134}[dx]):
        raise ValueError("Unexpected corridor or terrain mask")
    inv = ~profile["transform"]
    measure(line,z,inv,dest)
    records, summary, windows = [], [], {}
    for s in range(100, 20000, 100):
        center = line.interpolate(s)
        p, q = line.interpolate(s-20), line.interpolate(s+20)
        normal = np.array([p.y-q.y,q.x-p.x])
        normal /= np.linalg.norm(normal)
        def cell(x,y):
            c,r = inv * (x,y)
            return int(np.floor(r)), int(np.floor(c))
        r,c = cell(center.x,center.y)
        origin=np.array([center.x,center.y])
        samples={0:z[r,c]}
        for side in (-1,1):
            ray=LineString([origin,origin+side*normal*500])
            hits=ray.intersection(line)
            distances=[center.distance(pt) for pt in getattr(hits,'geoms',[hits]) if not pt.is_empty]
            limit=min([d for d in distances if d>0.01]+[501])
            for dist in np.arange(dx,501,dx):
                if dist>=limit:break
                i,j=cell(*(origin+normal*side*dist))
                if not (0<=i<z.shape[0] and 0<=j<z.shape[1] and np.isfinite(z[i,j])):break
                samples[side*dist]=z[i,j]
        offsets=sorted(samples)
        heights=[samples[i] for i in offsets]
        # Fixed local reference for both engines. No hydraulic connectivity implied.
        plane = float(z[r,c])+0.5
        radius = int(50/dx)
        window = z[r-radius:r+radius+1,c-radius:c+radius+1]
        windows[str(s)] = window.copy()
        result = volume.surface_volume(window,dx,dy,plane=plane,reference="BELOW")
        counts,_ = connectivity(window,plane)
        summary.append([s,plane,result['area_2d'],result['volume'],dx,*counts])
        records.extend([s,i,float(h)] for i,h in zip(offsets,heights))
    assert len(summary)>=190 and all(0 < a <= 10000.01 and v > 0 for _,_,a,v,*_ in summary)
    test = np.array([[0,1,1],[1,0,1],[1,np.nan,0]])
    assert connectivity(test,.5)[0] == [1,2,2]
    flat = volume.surface_volume(np.zeros((3,3)),10,10,plane=1,reference="BELOW")
    assert abs(flat["volume"]-400)<1e-6
    for name,header,rows in [('sections','chainage,offset,elevation',records),
                              ('surfaces','chainage,plane,area,volume,resolution,connected_cells,isolated_cells,isolated_regions',summary)]:
        with (dest/(name+'.csv')).open('w',newline='') as f:
            w=csv.writer(f)
            w.writerow(header.split(','))
            w.writerows(rows)
    from floodplain import prepare_reaches, baseline
    prepare_reaches(z,profile,line,dest,summary)
    baseline(dest)
    np.savez(dest/"windows.npz", **windows)
    print(f"River Architect | {dx:g} m | {valid} cells | {len(summary)} complete sections",flush=True)

if __name__=="__main__":
    if sys.argv[1]=="volume":
        with np.load(Path(sys.argv[2])/"windows.npz") as data:
            w=data[str(int(sys.argv[3]))]
            step=100/(w.shape[0]-1)
            metrics=volume.surface_volume(w,step,step,plane=float(sys.argv[4]),reference="BELOW")
            counts,grid = connectivity(w,float(sys.argv[4]))
            print(metrics["area_2d"],metrics["volume"],*counts)
            np.savetxt(sys.stdout,grid,fmt="%d")
    else:
        prepare(Path(sys.argv[1]),Path(sys.argv[2]),Path(sys.argv[3]))
