# Use the complete package when installed, otherwise load the pinned, unmodified function.
if (requireNamespace("fluvgeo", quietly=TRUE)) {
  metrics_at <- fluvgeo::xs_metrics
  stress_at <- fluvgeo::shear_stress
  power_at <- fluvgeo::stream_power
} else {
  library(assertthat)
  source(Sys.getenv("FLUVGEO_XS","/opt/fluvgeo/R/xs_geometry.R"))
  source(file.path(dirname(Sys.getenv("FLUVGEO_XS","/opt/fluvgeo/R/xs_geometry.R")),"xs_metrics.R"))
  metrics_at <- xs_metrics
  for (f in c("gte.R","shear_stress.R","stream_power.R")) source(file.path(dirname(Sys.getenv("FLUVGEO_XS","/opt/fluvgeo/R/xs_geometry.R")),f))
  stress_at <- shear_stress
  power_at <- stream_power
}
root <- Sys.getenv("IPSWICH_DATA","/opt/ipswich")
sections <- read.csv(file.path(root,"sections.csv"))
surfaces <- read.csv(file.path(root,"surfaces.csv"))
read_layer <- function(name) read.csv(file.path(root,paste0(name,".csv")))
reaches <- read_layer("reaches")
overall <- read_layer("overall")
bends <- read_layer("bends")
profile <- read_layer("profile")
section_at <- function(s,rise=.5,adaptive=TRUE) {
  p <- sections[sections$chainage==s,]
  threshold <- p$elevation[p$offset==0]+2*rise
  limit <- function(side) {
    d <- side*p$offset
    z <- p$elevation[order(d)]
    d <- sort(d)
    if(!adaptive) return(min(50,max(d)))
    for(i in which(d>=50)){
      if(all(z[d>=d[i]-10 & d<=d[i]]>threshold))return(d[i])
    }
    max(d)
  }
  p[p$offset >= -limit(-1) & p$offset <= limit(1),]
}
dimensions <- function(p, rise) {
  z <- p$elevation / 0.3048
  base <- z[p$offset==0]
  stopifnot(length(base)==1, all(is.finite(z)), all(diff(p$offset)>0))
  # xs_metrics removes rows with NA. Mark unused metadata explicitly as unavailable.
  pts <- data.frame(Seq=1L, POINT_X="unknown", POINT_Y="unknown",
      POINT_M=p$offset-min(p$offset), Watershed_Area_SqMile="unknown",
      km_to_mouth="unknown", DEM_Z=z, Detrend_DEM_Z=100+(z-base), ReachName="Ipswich")
  # The upstream 100 ft detrended reference is the local center cell.
  # Tied minimum DEM samples can yield duplicate rows with identical dimensions.
  r <- metrics_at(pts,"Ipswich",1L,100+rise/.3048)[1,]
  ends <- p$elevation[c(1,nrow(p))]
  dry <- function(level) {
    x <- p$offset
    min(x)<=-10 && max(x)>=10 && all(p$elevation[x<=min(x)+10 | x>=max(x)-10]>level)
  }
  bounded <- dry(base*.3048+rise)
  fp <- dry(base*.3048+2*rise)
  data.frame(width_m=r$xs_width*.3048,mean_depth_m=r$xs_depth*.3048,
    area_m2=r$xs_area*.3048^2,elevation_m=r$bankfull_elev*.3048,
    flood_plane_m=r$floodprone_elev*.3048,flood_width_m=r$fp_width*.3048,
    flood_area_m2=r$fp_area*.3048^2,width_depth=if(bounded)r$xs_width_depth_ratio else NA_real_,
    entrenchment=if(fp)r$xs_entrenchment_ratio else NA_real_,
    bounded=bounded,flood_bounded=fp,start_offset_m=min(p$offset),end_offset_m=max(p$offset),span_m=diff(range(p$offset)))
}
surface_at <- function(s,plane) {
  out <- system2(Sys.getenv("PYTHON","python3"),
    c("terrain.py","volume",shQuote(root),as.integer(s),sprintf("%.10f",plane)),stdout=TRUE)
  v <- scan(text=paste(out,collapse=" "),quiet=TRUE)
  n <- sqrt(length(v)-5)
  stopifnot(n %in% c(11,101),all(is.finite(v)),all(v>=0))
  list(stats=v[1:5],grid=matrix(v[-(1:5)],n,n,byrow=TRUE))
}

hydraulics <- function(d,slope_pct,q,grain,critical) {
  stopifnot(all(is.finite(c(q,grain,critical))),q>0,grain>0,critical>0)
  slope <- slope_pct/100
  ok <- d$bounded & d$width_m>0 & d$area_m2>0
  # Original fluvgeo routines use ft and square ft for geometry, SI flow and fractional slope.
  raw <- data.frame(xs_width=d$width_m/.3048,xs_area=d$area_m2/.3048^2,
                    drainage_area=NA_real_,slope_gte_zero=pmax(slope,0))
  fg <- power_at(stress_at(raw),"model_measure",discharge_value=q)
  valid <- is.finite(slope) & slope>0
  vel <- q/d$area_m2
  depth <- d$area_m2/d$width_m
  ra <- matrix(NA_real_,nrow(d),3)
  if(any(ok)){
    path <- tempfile()
    on.exit(unlink(path))
    write.table(cbind(vel[ok],depth[ok],grain/1000),path,row.names=FALSE,col.names=FALSE)
    lines <- system2(Sys.getenv("PYTHON","python3"),c("mobility.py",shQuote(path)),stdout=TRUE)
    stopifnot(is.null(attr(lines,"status")),length(lines)==sum(ok))
    ra[ok,] <- as.matrix(read.table(text=lines))
  }
  data.frame(slope_pct=slope_pct,flow_m3s=q,D84_mm=grain,critical_shields=critical,
    hydraulic_depth_m=ifelse(ok,depth,NA_real_),velocity_ms=ifelse(ok,vel,NA_real_),
    slope_shear_pa=ifelse(ok & valid,fg$shear_stress_weight*47.88025898,NA_real_),
    power_W_per_m=ifelse(valid,fg$stream_power,NA_real_),
    unit_power_W_per_m2=ifelse(valid & ok,fg$unit_stream_power,NA_real_),
    velocity_shear_pa=ra[,1],shields84=ra[,2],
    mobility_ratio=ra[,2]/critical,threshold_met=ra[,2]>=critical)
}

coverage <- read_layer("coverage")
station_reach <- findInterval(surfaces$chainage,reaches$start_m)
bank_geometry <- function(i,d,adaptive=TRUE) {
  safe <- function(x) if(length(x)) median(x) else NA_real_
  b <- d$bounded
  f <- d$flood_bounded
  data.frame(start_m=reaches$start_m[i],end_m=reaches$end_m[i],adaptive=adaptive,
    sections=nrow(d),usable=sum(b),flood_usable=sum(f),
    median_width_m=safe(d$width_m[b]),median_hydraulic_depth_m=safe(d$area_m2[b]/d$width_m[b]),
    median_area_m2=safe(d$area_m2[b]),median_width_depth=safe(d$width_depth[b]),
    median_flood_width_m=safe(d$flood_width_m[f]),median_entrenchment=safe(d$entrenchment[f]))
}
reach_trial <- function(i,rise,adaptive) {
  ss <- surfaces$chainage[station_reach==i]
  d <- do.call(rbind,lapply(ss,function(s) dimensions(section_at(s,rise,adaptive),rise)))
  lines <- system2(Sys.getenv("PYTHON","python3"),
    c("floodplain.py",shQuote(root),as.integer(i),sprintf("%.6f",rise)),stdout=TRUE)
  stopifnot(is.null(attr(lines,"status")))
  a <- scan(text=lines[1],quiet=TRUE)
  stopifnot(length(a)==11,a[1]==i,a[10]*a[11]<=490000)
  grid <- scan(text=paste(lines[-1],collapse="\n"),quiet=TRUE)
  stopifnot(length(grid)==a[10]*a[11])
  summary <- coverage[i,,drop=FALSE]
  summary[1,] <- as.list(a[1:9])
  list(summary=cbind(summary,bank_geometry(i,d,adaptive)),
       grid=matrix(grid,a[10],a[11],byrow=TRUE),details=data.frame(chainage_m=ss,d))
}
