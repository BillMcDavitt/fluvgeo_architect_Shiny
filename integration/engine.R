# Use the complete package when installed, otherwise load the pinned, unmodified function.
if (requireNamespace("fluvgeo", quietly=TRUE)) {
  metrics_at <- fluvgeo::xs_metrics
} else {
  library(assertthat)
  source(Sys.getenv("FLUVGEO_XS","/opt/fluvgeo/R/xs_geometry.R"))
  source(file.path(dirname(Sys.getenv("FLUVGEO_XS","/opt/fluvgeo/R/xs_geometry.R")),"xs_metrics.R"))
  metrics_at <- xs_metrics
}
root <- Sys.getenv("IPSWICH_DATA","/opt/ipswich")
sections <- read.csv(file.path(root,"sections.csv"))
surfaces <- read.csv(file.path(root,"surfaces.csv"))
section_at <- function(s) sections[sections$chainage==s,]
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
  bounded <- all(ends > base*.3048+rise)
  fp <- all(ends > base*.3048+2*rise)
  data.frame(width_m=r$xs_width*.3048,mean_depth_m=r$xs_depth*.3048,
    area_m2=r$xs_area*.3048^2,elevation_m=r$bankfull_elev*.3048,
    flood_plane_m=r$floodprone_elev*.3048,flood_width_m=r$fp_width*.3048,
    flood_area_m2=r$fp_area*.3048^2,width_depth=if(bounded)r$xs_width_depth_ratio else NA_real_,
    entrenchment=if(fp)r$xs_entrenchment_ratio else NA_real_,
    bounded=bounded,flood_bounded=fp)
}
surface_at <- function(s,plane) {
  out <- system2(Sys.getenv("PYTHON","python3"),
    c("terrain.py","volume",shQuote(root),as.integer(s),sprintf("%.10f",plane)),stdout=TRUE)
  v <- scan(text=paste(out,collapse=" "),quiet=TRUE)
  n <- sqrt(length(v)-5)
  stopifnot(n %in% c(11,101),all(is.finite(v)),all(v>=0))
  list(stats=v[1:5],grid=matrix(v[-(1:5)],n,n,byrow=TRUE))
}
