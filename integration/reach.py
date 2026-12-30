"""Centerline screening metrics. No inferred banklines."""
import numpy as np
from scipy.ndimage import gaussian_filter1d
from scipy.signal import find_peaks
from shapely.geometry import LineString, Point

def measure(line,z,inv,dest):
    s=np.r_[np.arange(0,line.length,10.),line.length]
    xy=np.array([line.interpolate(d).coords[0] for d in s])
    elev=[]
    for x,y in xy:
        c,r=inv*(x,y)
        elev.append(z[int(r),int(c)])
    elev=np.asarray(elev)
    def geometry(i,j):
        chord=np.linalg.norm(xy[j]-xy[i])
        valid=np.isfinite(elev[i:j+1])
        slope=-100*np.polyfit(s[i:j+1][valid],elev[i:j+1][valid],1)[0]
        return (s[i],s[j],s[j]-s[i],chord,(s[j]-s[i])/chord,slope,valid.sum())
    hdr="start_m,end_m,length_m,chord_m,sinuosity,slope_pct,valid_samples"
    def save(name,rows,header):
        np.savetxt(dest/(name+".csv"),rows,delimiter=",",header=header,comments="",fmt="%.9f")
    rows=[geometry(i,min(i+100,len(s)-1)) for i in range(0,len(s)-1,100)]
    assert all(r[4]>=.999999 and r[6]>=.9*(r[2]/10) for r in rows)
    save("reaches",rows,hdr)
    save("overall",[geometry(0,len(s)-1)],hdr)
    save("profile",np.column_stack((s,xy,elev)),"station,east,north,elevation")
    smooth=gaussian_filter1d(xy,3,axis=0,mode="nearest")
    angle=np.unwrap(np.arctan2(*np.gradient(smooth,axis=0).T[::-1]))
    curvature=np.gradient(angle,10.)
    candidates=find_peaks(abs(curvature),height=.003,distance=10,prominence=.002)[0]
    peaks=[]
    for i in candidates:
        if i<6 or i>=len(s)-6:continue
        if peaks and curvature[i]*curvature[peaks[-1]]>0:
            if abs(curvature[i])>abs(curvature[peaks[-1]]):peaks[-1]=i
        else:peaks.append(i)
    bends=[]
    for a,b,c in zip(peaks,peaks[1:],peaks[2:]):
        axis=LineString([xy[a],xy[c]])
        bends.append([s[a],s[b],s[c],axis.length,axis.distance(Point(xy[b])),
                      1/abs(curvature[b]),np.sign(curvature[b]),*xy[b]])
    assert len(bends)>0
    save("bends",bends,"start_m,apex_m,end_m,wavelength_m,apex_offset_m,radius_m,turn,east,north")
    print("Profile, reaches, overlapping bend triplets",len(s),len(rows),len(bends))
