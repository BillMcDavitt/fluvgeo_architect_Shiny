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


import local_cal as cal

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

class Spring(Drawdown):
    def __init__(self,year,stress):
        super().__init__(1,50,stress)
        self.year=year
        self.flow_series=cal.season(year)
        self.parameters=RecruitmentParameters(species="Silver maple scenario",
            seed_start=(5,15),seed_end=(5,28),baseflow_start=(6,27),
            recession_stress=stress,recession_lethal=2*stress)
        self.levels=np.array(list(self.flow_series.values()))
        self.high=self.levels[2:17].max()

    def scores(self,z):
        # Equal inundation histories between consecutive distinct daily stages.
        breaks=np.unique(self.levels)
        self._dem=np.r_[breaks[0]-1,breaks][None,:]
        exposed=np.zeros_like(self.dem,dtype=bool)
        for prior,now in zip(self.levels[2:16],self.levels[3:17]):
            exposed|=(prior>self.dem)&(now<=self.dem)
        a,b,_=self.recession_and_inundation(np.ones_like(self.dem,dtype=bool))
        return (a*b*exposed)[0,np.searchsorted(breaks,z,side="right")]

def fit(obs):
    year,height,alive=obs.T
    assert len(obs)>=6 and np.isfinite(obs).all() and np.all(height>0)
    assert set(alive)=={0,1} and set(year)<=set(range(2016,2026))
    tests=[]
    for stress in np.arange(.5,10.1,.5):
        score=np.zeros(len(obs))
        for y in np.unique(year):
            mask=year==y
            score[mask]=Spring(int(y),stress).scores(height[mask])
        loss=np.mean((score-alive)**2)
        tests.append((loss,abs(stress-2.5),stress))
    loss,_,stress=min(tests)
    if np.ptp([t[0] for t in tests])<1e-10:
        raise ValueError("No sensitivity")
    return stress,loss

def assess(z,seed,feature,slope,d84,high,days,stress,year=0):
    valid=np.isfinite(z)
    land=valid & ~seed & (z>0)
    threshold=FEATURES[feature].tau_cr
    events=[]
    for years,h in cal.events if year else [(2,.5),(5,1.),(10,1.5),(25,2.)]:
        wet=classify(z,seed,h)[0] & land
        theta=(h-z[land])*slope/(1.68*d84/1000)
        events.append(np.where(wet[land] & (theta>=threshold),years,np.nan))
    failure=np.full(z.shape,-1,dtype=np.int16)
    failure[valid]=0
    if wet.any():
        first=LifespanDesign._first_failure(events)
        failure[land]=np.where(wet[land],np.nan_to_num(first,nan=26),0)
    model=Spring(year,stress) if year else Drawdown(high,days,stress)
    if year: high=model.high
    band=land & (z<high) & classify(z,seed,high)[0]
    score=np.full(z.shape,-1,dtype=np.float32)
    score[valid]=0
    score[band]=model.scores(z[band])
    return failure,score,band

def run(root,i,feature="Generic",slope=.001,d84=12,high=1.,days=50,stress=2.5,year=2025,out=None,edited=False):
    with np.load(root/f"reach{i}.npz") as d:
        z,seed,step=d["z"],d["target"],int(d["step"])
        transform=from_origin(float(d["west"]),float(d["north"]),step,step)
    if edited:
        with rasterio.open(out/"change.tif") as src:
            assert src.transform==transform and src.shape==z.shape and src.crs.to_epsg()==26919
            delta=src.read(1,masked=True).filled(np.nan)
            assert np.array_equal(np.isfinite(delta),np.isfinite(z))
            z+=delta
    field=out/"field.csv" if out else None
    n=0
    loss=""
    if year and field and field.exists():
        obs=np.loadtxt(field,delimiter=",",ndmin=2)
        stress,loss=fit(obs)
        n=len(obs)
    a,b,band=assess(z,seed,feature,slope,d84,high,days,stress,year)
    if year:
        high=Spring(year,stress).high
        days=44
    area=lambda mask: float(mask.sum(dtype=np.float64)*step**2/10000)
    row=dict(reach=i,grid_m=step,terrain="graded" if edited else "existing",
        feature=feature,slope=slope,D84_mm=d84,theta_cr=FEATURES[feature].tau_cr,
        year=year,field_n=n,fit_mse=loss,spring_m=high,days=days,stress_cm_day=stress,exposed_event_ha=area(a>0),
        **{f"first_{k}y_ha":area(a==k) for k in (2,5,10,25)},
        no_failure_ha=area(a==26),spring_band_ha=area(band),
        favorable_ha=area(b==1),partial_ha=area((b>0)&(b<1)))
    if year:
        row["reference_ft"]=cal.base
        for (t,h),q,g in zip(cal.events,cal.flows,cal.levels):
            row.update({f"q{t}_cfs":q,f"gage{t}_ft":g,f"rise{t}_m":h})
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
        assert np.allclose(cal.flows,[1120,1826,2336,3188.8])
        for year in range(2016,2026):
            v=Spring(year,2.5).scores(np.arange(.01,.4,.01))
            assert np.all((v>=0)&(v<=1))
        # Synthetic plots exercise fitting only. Never included in map results.
        test=np.array([[2025,h,int(h<.1)] for h in np.arange(.01,.23,.01)])
        assert fit(test)[0]==1.
        rows=[run(root,i) for i in range(1,21)]
        save(root/"life-screen.csv",rows)
        print(sum(r["favorable_ha"] for r in rows))
    else:
        out=Path(sys.argv[2])
        i,feature,slope,d84,high,days,stress,year=sys.argv[3:]
        args=(root,int(i),feature,float(slope),float(d84),float(high),int(days),float(stress),int(year),out)
        rows=[run(*args)]
        if (out/"change.tif").exists():rows.append(run(*args,edited=True))
        save(out/"life.csv",rows)
