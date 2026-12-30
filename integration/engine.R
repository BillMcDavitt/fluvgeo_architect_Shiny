# Use the complete package when installed, otherwise load the pinned, unmodified function.
if (requireNamespace("fluvgeo", quietly=TRUE)) {
  geometry <- fluvgeo::xs_geometry
} else {
  library(assertthat)
  source(Sys.getenv("FLUVGEO_XS","/opt/fluvgeo/R/xs_geometry.R"))
  geometry <- xs_geometry
}
root <- Sys.getenv("IPSWICH_DATA","/opt/ipswich")
sections <- read.csv(file.path(root,"sections.csv"))
surfaces <- read.csv(file.path(root,"surfaces.csv"))
section_at <- function(s) sections[sections$chainage==s,]
dimensions <- function(p, rise) {
  z <- p$elevation / 0.3048
  base <- z[p$offset==0]
  stopifnot(length(base)==1, all(is.finite(z)), all(diff(p$offset)>0))
  # xs_geometry requires these metadata columns but only consumes distance and elevation.
  pts <- data.frame(Seq=seq_along(z), POINT_X=NA_real_, POINT_Y=NA_real_,
      POINT_M=p$offset-min(p$offset), Watershed_Area_SqMile=NA_real_,
      km_to_mouth=NA_real_, DEM_Z=z, Detrend_DEM_Z=z-base, ReachName="Ipswich")
  result <- geometry(pts, rise/0.3048)
  data.frame(width_m=result$xs_width*.3048, mean_depth_m=result$xs_depth*.3048,
             area_m2=result$xs_area*.3048^2, elevation_m=result$ground_elev*.3048)
}
surface_at <- function(s,plane) {
  out <- system2(Sys.getenv("PYTHON","python3"),
    c("terrain.py","volume",shQuote(root),as.integer(s),sprintf("%.10f",plane)),stdout=TRUE)
  v <- scan(text=paste(out,collapse=" "),quiet=TRUE)
  stopifnot(length(v)==2,all(is.finite(v)),all(v>=0))
  v
}
