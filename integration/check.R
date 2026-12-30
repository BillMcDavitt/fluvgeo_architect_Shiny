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

h <- hydraulics(metrics,reaches$slope_pct[findInterval(surfaces$chainage,reaches$start_m)],10,16,.045)
stopifnot(all(is.na(h$shields84)==!metrics$bounded),
 all(is.na(h$power_W_per_m)==(h$slope_pct<=0)),
 all(h$threshold_met[metrics$bounded]==(h$mobility_ratio[metrics$bounded]>=1)))
probe <- hydraulics(data.frame(width_m=c(5,5),area_m2=c(10,10),bounded=TRUE),c(.1,-.1),10,16,.045)
stopifnot(abs(probe$slope_shear_pa[1]-19.61)<.05,abs(probe$power_W_per_m[1]-98)<1e-6,
 abs(probe$unit_power_W_per_m2[1]-19.6)<1e-6,is.na(probe$slope_shear_pa[2]))
write.csv(cbind(surfaces,metrics,h),file.path(root,"hydraulics.csv"),row.names=FALSE)
print(table(h$threshold_met,useNA="always"))

baseline <- cbind(coverage,do.call(rbind,lapply(1:20,function(i)
  bank_geometry(i,metrics[station_reach==i,]))))
stopifnot(sum(baseline$sections)==199,sum(baseline$usable)==sum(metrics$bounded),
 all(baseline$added_ha>=baseline$reconnected_ha),
 all(baseline$isolated_ha>=baseline$reconnected_ha),
 max(abs(baseline$high_connected_ha-baseline$connected_ha-baseline$added_ha))<1e-7,
 abs(sum(baseline$mapped_ha)-if(surfaces$resolution[1]==1)1422.6134 else 1445.14)<.001)
trial <- reach_trial(12,.5,TRUE)
stopifnot(isTRUE(all.equal(as.numeric(unlist(trial$summary[1,1:9])),as.numeric(unlist(coverage[12,])),tolerance=1e-6)))
write.csv(baseline,file.path(root,"bankfull.csv"),row.names=FALSE)
cat("20 non-overlapping reach summaries passed\n")
