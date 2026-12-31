"""Offline calibration from the repository USGS snapshot, without executing JS."""
import datetime as dt
import json
from pathlib import Path
import numpy as np

def records():
    fields={}
    snapshot=Path(__file__).with_name("ipswich.js")
    if not snapshot.exists():
        snapshot=snapshot.parent.parent/"ipswich.js"
    for line in snapshot.read_text().splitlines():
        name,_,data=line.partition(":")
        if name in ("peaks","rating","daily"):
            fields[name]=json.JSONDecoder().raw_decode(data)[0]
    return fields

data=records()
stage,q=np.array(data["rating"]).T
peaks=np.sort([r[1] for r in data["peaks"]])[::-1]
daily=np.array(data["daily"])
assert len(peaks)==95 and len(daily)==3653 and np.all(np.diff(q)>=0)
# Use the midpoint for tied rounded discharges.
values,start,count=np.unique(q,return_index=True,return_counts=True)
heights=(stage[start]+stage[start+count-1])/2

def rating(flow):
    if np.min(flow)<values.min() or np.max(flow)>values.max():
        raise ValueError("Outside rating")
    return np.interp(flow,values,heights)

base=float(rating(np.median(daily)))
periods=[2,5,10,25]
flows=np.interp(96/np.array(periods),np.arange(1,96),peaks)
levels=rating(flows)
events=list(zip(periods,(levels-base)*.3048))

def season(year):
    start=dt.date(year,5,12)
    i=(start-dt.date(2015,10,1)).days
    return {start+dt.timedelta(days=k):float(h) for k,h in
            enumerate((rating(daily[i:i+47])-base)*.3048)}

if __name__=="__main__":
    print(base,flows,levels,events)
    for y in range(2016,2026):
        s=season(y)
        print(y,min(s.values()),max(s.values()))
