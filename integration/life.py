"""Scenario screening on the Ipswich relative elevation grid."""
import datetime as dt
import logging
import threading
import sys
from pathlib import Path

import numpy as np
import rasterio
from rasterio.transform import from_origin
from riverarchitect.lifespan import FEATURES, LifespanDesign
from riverarchitect.recruitment import RecruitmentParameters, RecruitmentPotential
from floodplain import classify
from restoration import save


class Drawdown(RecruitmentPotential):
    """Evaluate the upstream daily model once per distinct exposure day."""
    def __init__(self, high, days, stress):
        self.year=2024
        start=dt.date(self.year,5,2)
        end=start+dt.timedelta(days=days)
        self.parameters=RecruitmentParameters(baseflow_start=(end.month,end.day),
            # Include mathematical equality despite roundoff in daily differences.
            recession_stress=stress-1e-10,recession_lethal=2*stress-1e-10)
        self.cm_per_length=100
        self.logger=logging.getLogger(__name__)
        self._local=threading.local()
        self.flow_series={start+dt.timedelta(days=d):high*(1-max(d,0)/days)
                          for d in range(-3,days+1)}
        self.levels=np.array(list(self.flow_series.values())[3:])
        self._dem=self.levels[None,:]

    def wle_for(self,level):
        return np.full_like(self.dem,level)

    def scores(self,z):
        a,b,_=self.recession_and_inundation(np.ones_like(self.dem,dtype=bool))
        day=np.searchsorted(-self.levels,-z)
        return (a*b)[0,day]*(day<=49)

def assess(z,seed,feature,slope,d84,high,days,stress):
    valid=np.isfinite(z)
    land=valid & ~seed & (z>0)
    threshold=FEATURES[feature].tau_cr
    events=[]
    for years,h in [(2,.5),(5,1.),(10,1.5),(25,2.)]:
        wet=classify(z,seed,h)[0] & land
        theta=(h-z[land])*slope/(1.68*d84/1000)
        events.append(np.where(wet[land] & (theta>=threshold),years,np.nan))
    failure=np.full(z.shape,-1,dtype=np.int16)
    failure[valid]=0
    if wet.any():
        first=LifespanDesign._first_failure(events)
        failure[land]=np.where(wet[land],np.nan_to_num(first,nan=26),0)
    band=land & (z<high) & classify(z,seed,high)[0]
    score=np.full(z.shape,-1,dtype=np.float32)
    score[valid]=0
    score[band]=Drawdown(high,days,stress).scores(z[band])
    return failure,score,band

def run(root,i,feature="Generic",slope=.001,d84=12,high=1.,days=50,stress=2.5,out=None,edited=False):
    with np.load(root/f"reach{i}.npz") as d:
        z,seed,step=d["z"],d["target"],int(d["step"])
        transform=from_origin(float(d["west"]),float(d["north"]),step,step)
    if edited:
        with rasterio.open(out/"change.tif") as src:
            assert src.transform==transform and src.shape==z.shape and src.crs.to_epsg()==26919
            delta=src.read(1,masked=True).filled(np.nan)
            assert np.array_equal(np.isfinite(delta),np.isfinite(z))
            z+=delta
    a,b,band=assess(z,seed,feature,slope,d84,high,days,stress)
    area=lambda mask: float(mask.sum(dtype=np.float64)*step**2/10000)
    row=dict(reach=i,grid_m=step,terrain="graded" if edited else "existing",
        feature=feature,slope=slope,D84_mm=d84,theta_cr=FEATURES[feature].tau_cr,
        spring_m=high,days=days,stress_cm_day=stress,exposed_event_ha=area(a>0),
        **{f"first_{k}y_ha":area(a==k) for k in (2,5,10,25)},
        no_failure_ha=area(a==26),spring_band_ha=area(band),
        favorable_ha=area(b==1),partial_ha=area((b>0)&(b<1)))
    if out:
        with rasterio.open(out/"life.tif","w",driver="GTiff",height=z.shape[0],width=z.shape[1],
             count=2,dtype="float32",crs="EPSG:26919",transform=transform,nodata=-1,compress="deflate") as dst:
            for k,(grid,name) in enumerate([(a,"First event years (26 none, 0 outside)"),(b,"Recruitment index")],1):
                dst.write(grid.astype("float32"),k)
                dst.set_band_description(k,name)
                stride=max(1,int(np.ceil(max(z.shape)/600)))
                np.savetxt(out/f"{k}.txt",grid[::stride,::stride],fmt="%.4g")
    return row

if __name__=="__main__":
    root=Path(sys.argv[1])
    if len(sys.argv)==2:
        z=np.array([[0,.1,.9,1.9,3,np.nan]])
        seed=z==0
        a,b,_=assess(z,seed,"Generic",.001,12,1,50,2.5)
        assert a.tolist()==[[0,10,26,26,0,-1]],a
        assert b[0,1]==1 and Drawdown(1,10,2.5).scores(np.array([.1]))[0]==0
        rows=[run(root,i) for i in range(1,21)]
        save(root/"life-screen.csv",rows)
        print(sum(r["favorable_ha"] for r in rows))
    else:
        out=Path(sys.argv[2])
        i,feature,slope,d84,high,days,stress=sys.argv[3:]
        args=(root,int(i),feature,float(slope),float(d84),float(high),int(days),float(stress),out)
        rows=[run(*args)]
        if (out/"change.tif").exists():rows.append(run(*args,edited=True))
        save(out/"life.csv",rows)
