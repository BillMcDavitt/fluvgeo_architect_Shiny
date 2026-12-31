"""Strict downhill D8 routing on the bundled 10 m corridor DEM."""
from pathlib import Path
import sys
import numpy as np
import rasterio
from scipy.ndimage import binary_erosion

def route(z, step):
    valid=np.isfinite(z)
    src=np.flatnonzero(valid)
    row,col=np.unravel_index(src,z.shape)
    pad=np.pad(z,1,constant_values=np.nan)
    best=np.zeros(src.size)
    dst=np.full(z.size,-1,dtype=np.int64)
    for dr,dc in [(0,1),(1,0),(0,-1),(-1,0),(1,1),(1,-1),(-1,-1),(-1,1)]:
        slope=(z[row,col]-pad[row+1+dr,col+1+dc])/(step*np.hypot(dr,dc))
        ok=slope>best
        dst[src[ok]]=src[ok]+dr*z.shape[1]+dc
        best[ok]=slope[ok]
    edge=(valid & ~binary_erosion(valid,np.ones((3,3)))).ravel()
    area=valid.ravel().astype('int64')
    for i in src[np.argsort(z.ravel()[src])[::-1]]:
        j=dst[i]
        if j>=0:
            area[j]+=area[i]
            edge[j]|=edge[i]
    assert area[dst<0].sum()==len(src)
    return dst,area,edge

if __name__=='__main__':
    d,a,e=route(np.array([[4.,3.,2.],[3.,2.,1.],[2.,1.,0.]]),10)
    assert d[0]==4 and d[4]==8 and a[8]==9 and e[8]
    assert route(np.ones((3,3)),10)[0].max()==-1
    with rasterio.open(sys.argv[1]) as f:
        assert f.crs.to_epsg()==26919 and f.res==(10,10)
        z=f.read(1,masked=True).astype('float64').filled(np.nan)
        d,a,e=route(z,10)
        idx=np.flatnonzero((d>=0)&(a>=10))
        def xy(i):
            r,c=np.unravel_index(i,z.shape)
            return f.transform*(c+.5,r+.5)
        x,y=xy(idx)
        u,v=xy(d[idx])
        np.savetxt(Path(sys.argv[2])/'paths.csv',np.column_stack([x,y,u,v,a[idx],e[idx]]),
            header='x,y,to_x,to_y,cells,edge',comments='',delimiter=',',fmt=['%.3f']*4+['%d','%d'])
        print('Downhill links at 0.1 ha:',len(idx))
