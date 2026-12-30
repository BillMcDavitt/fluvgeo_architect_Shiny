source("engine.R")
stopifnot(nrow(surfaces)==199, !anyDuplicated(surfaces$chainage))
metrics <- do.call(rbind,lapply(surfaces$chainage,function(s) dimensions(section_at(s),.5)))
stopifnot(all(is.finite(as.matrix(metrics[1:7]))),all(metrics$flood_width_m>=metrics$width_m),
          all(is.na(metrics$entrenchment)==!metrics$flood_bounded),
          all(abs(metrics$flood_plane_m-metrics$elevation_m-.5)<1e-6),all(metrics$area_m2>0),
          max(abs(metrics$elevation_m-surfaces$plane))<1e-6)
fixed <- do.call(rbind,lapply(surfaces$chainage,function(s) dimensions(section_at(s,.5,FALSE),.5)))
stopifnot(nrow(reaches)==20,all(reaches$sinuosity>=1),all(bends$wavelength_m>0),
          abs(overall$sinuosity-overall$length_m/overall$chord_m)<1e-6,
          all(diff(bends$apex_m)>0), all(metrics$span_m>=fixed$span_m),
          all(metrics$span_m<=1000),sum(metrics$flood_bounded)>sum(fixed$flood_bounded))
cat("Fixed / adaptive flood coverage",sum(fixed$flood_bounded),sum(metrics$flood_bounded),"extended",sum(metrics$span_m>100),"\n")
metrics$fixed_flood_bounded <- fixed$flood_bounded
flat <- dimensions(data.frame(offset=-50:50,elevation=rep(10,101)),.5)
stopifnot(abs(flat$area_m2-50)<.001, abs(flat$mean_depth_m-.5)<1e-6)
i <- which(surfaces$chainage==5000)
v <- surface_at(5000,surfaces$plane[i])
stopifnot(max(abs(v$stats-unlist(surfaces[i,c("area","volume","connected_cells","isolated_cells","isolated_regions")])))<.001)
stopifnot(sum(v$grid==2)==v$stats[3],sum(v$grid==3)==v$stats[4])
cat("Bounded trial and flood-prone sections, windows with isolated lows:",
 sum(metrics$bounded),sum(metrics$flood_bounded),sum(surfaces$isolated_regions>0),"\n")
write.csv(cbind(surfaces,metrics),file.path(root,"check.csv"),row.names=FALSE)
cat("Both engines passed on",nrow(metrics),"sections.\n")
