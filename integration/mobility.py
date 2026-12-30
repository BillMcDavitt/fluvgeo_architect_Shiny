"""Vectorized SI adapter to River Architect's D84 resistance model."""
import sys
import numpy as np
from riverarchitect import shear

def mobility(speed,depth,d84):
    r=shear.calculate_taux(speed, depth, d84, gravity=9.81, density_ratio=2.68)
    return np.column_stack((1000*r.ustar2,r.theta84,r.regime))

if __name__=="__main__":
    v,h,d=np.loadtxt(sys.argv[1],ndmin=2).T
    result=mobility(v,h,d)
    assert np.all(result[:,2]>0) and np.isfinite(result).all()
    assert np.allclose(result[:,0],result[:,1]*9810*1.68*d)
    np.savetxt(sys.stdout,result,fmt="%.14g")
