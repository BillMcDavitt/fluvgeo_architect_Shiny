# Ipswich River terrain lab

This branch adds a local Docker Compose service. The public Version 1.4 site remains on main. No commercial services, keys, uploads or external hosting are configured.

## Monitoring and drainage

The Docker build runs `python3 drain.py ipswich-corridor.tif .` in the application directory. For local R runs, generate paths.csv there with the repository DEM one directory above. Drainage always uses the 10 m corridor, including when higher-resolution transects are loaded. Choose a minimum contributing area of at least 0.1 ha. Links point from cell center to steepest lower D8 neighbor (cardinal ties preferred). Area includes the source cell. Flats and pits terminate paths. The edge flag propagates downstream from cells touching missing terrain. The network is a local screen, without depression filling, culverts, full basin area or stream ordering.

Apply a station and download Section CSV. For repeat measurements use numeric chainage, offset and elevation columns in metres. Supply the later file and optionally an earlier one. Align horizontal and vertical references first. The comparison uses piecewise-linear interpolation over shared offsets with additional points at every crossing. Gain minus loss is net cross-sectional area change in square metres, not a volume or rate. Vertical uncertainty is not modeled. No historical repeat survey is bundled.

Download analysis PDF captures applied geometry, hydraulic metrics and drainage. Supplying a valid later survey adds the overlay and change summary. Avoid confidential data on the public service.

## Version 2.1 | Local hydrology and silver maple calibration

Choose an Ipswich spring and screen restoration. The 20-reach download uses 2025 with no plot fit. Select Version 2.0 for the original assumptions. For non-Docker runs copy the repository's ipswich.js alongside local_cal.py. No network calls are needed for calibration.

**Floods.** The bundled [USGS 01102000 peaks](https://nwis.waterdata.usgs.gov/nwis/peak?site_no=01102000&agency_cd=USGS&format=rdb) include 95 water years (1931–2025), all flagged for uncertain regulation/diversion influence and four estimated. Interpolate descending discharge at rank 96/T (Weibull plotting positions). These empirical estimates are not Bulletin 17C design values. Invert [provisional rating 35](https://api.waterdata.usgs.gov/stac-files/ratings/USGS.01102000.exsa.rdb) with linear interpolation and midpoint stages at rounded ties. No extrapolation. Subtract stage at median 2016–2025 daily flow and convert feet to metres. This assumes the terrain reference represents median flow everywhere. Stage differences are proxies, not surveyed water surfaces.

**Recruitment.** The [watershed plan](https://www.mass.gov/files/2017-07/Ipswich%20River%20Watershed%20Action%20Plan.pdf#page=25) documents silver maple in Topsfield. The [species account](https://research.fs.usda.gov/silvics/silver-maple) informs spring timing. May 15–28 is an assumed window. Convert [USGS daily means](https://waterdata.usgs.gov/monitoring-location/USGS-01102000) to relative stages with the same rating, including estimated flows. Require connectivity at peak window stage and emergence during release. Replay May 12–June 27 with three lead days through River Architect, grouping elevations by identical submergence history. Multiply recession and inundation scores. Connectivity after peak, drainage delays, seed availability and substrate are unresolved. Tolerances start at the upstream template values, not measured maple responses.

**Optional field calibration.** Supply a CSV with year,height_m,alive for connected plots with known seed opportunity. Use survey cohort year 2016–2025, positive relative elevation in metres, and establishment by June 27 (1 or 0). Include both outcomes and 6–10,000 rows. Fit one shared stress threshold from 0.5 to 10 cm/day by 0.5 minimizing mean squared index error. Ties favor proximity to 2.5 then lower stress. Lethal rate remains twice stress. Flat error curves are rejected. Training error does not measure independent accuracy. Reserve separate years or plots for validation. No observed local plot outcomes are bundled.

## Version 2.0 | Feature lifespan and riparian recruitment

Apply a reach, optionally run grading, then select Screen restoration. Tables compare existing and edited surfaces. North-up previews sample pixels. The two-band EPSG 26919 GeoTIFF uses the latest terrain at full grid resolution with -1 for missing data. Default tables cover 20 reaches individually. Avoid adding overlapping footprints.

* Band 1 gives the first assumed event crossing the critical Shields stress on four-neighbor river-connected terrain above the reference outside the mapped river. Rises of 0.5, 1, 1.5 and 2 m stand in for 2, 5, 10 and 25 years. Zero means outside, 26 means no crossing through the largest event. Uniform-flow Shields stress is depth times assumed energy slope divided by 1.68 times D84 in metres. River Architect supplies feature thresholds (planting 0.06, grading and side channels 0.047) and minimum failure period. This omits burial, groundwater, structural damage and maintenance. These periods are hypothetical, not predicted lifetimes.
* Band 2 scores a separate linear drawdown from May 2 to zero. Positive initially connected elevations below the starting rise must emerge by June 20. River Architect evaluates daily recession and inundation once per exposure day. The score multiplies both survival indices (1 favorable, intermediate partial, 0 unsuitable or outside). The Fremont cottonwood example uses 14 and 28 days for inundation and a lethal decline twice the stress threshold. Monotonic decline assumes free drainage without rewetting. No local calibration, seed supply, substrate preparation, subsequent scour or groundwater model is included.
* Neither scenario uses measured flood frequencies or a local growing-season record. The terrain reference is fixed during grading. Footprints can change, so compare mapped extents alongside hectares.

## Version 1.9 | Habitat and recession screening

Select a station and apply the reach. Under Habitat suitability choose a Rainbow / Steelhead Trout life stage and two water rises above the fixed interpolated reference. Set minimum passage depth. Select Analyze recession. If a grading comparison is active, both terrain summaries appear and the maps show the proposed grade. Reapplying reach settings resets grading. Download the default screen for all 20 reaches or export the current study.

**Habitat.** The pinned River Architect Fish.xlsx workbook specifies US customary units. Depth and optional uniform speed are converted from m and m/s to feet and ft/s for sharc.FishDatabase and apply_curve. Default scoring uses depth only. With speed enabled, suitability is the geometric mean of depth and speed scores. Accessible weighted hectares sum cell area multiplied by the score over connected cells. Inaccessible terrain scores zero. These example curves have no Ipswich calibration. Temperature, substrate, cover and spatial velocity fields are absent. This is a partial SHArC integration.

**Isolation.** A passable cell must have at least the specified depth and a side-connected path of such cells to a submerged mapped channel cell inside its reach. River Architect disconnected_mask implements this component rule. At the lower rise each formerly accessible cell is either still accessible, deep enough but newly isolated, shallow but wet, or dry. Separate four-neighbor patches of newly isolated cells are counted, including single pixels. The isolated area does not depend on life stage at fixed passage depth. The isolated_upper_weighted_ha column weights that footprint by upper-stage suitability. This two-level screen does not simulate the timing or speed of drawdown, intermediate pool drainage, swimming, occupancy or mortality. No discharge-to-stage conversion is assumed.

**Exports.** GeoTIFF bands in EPSG 26919 are upper and lower accessible suitability (0–1), then recession class (0 initially inaccessible, 1 stays accessible, 2 newly isolated, 3 shallow, 4 dry). NoData is −9999. The browser map is downsampled. Areas and GeoTIFFs use the selected grid. Cells include the river and stop at reach boundaries. Large differences between resolutions or disconnected paths beyond mapped edges warrant checking in the field.

The 20-reach CSV uses existing terrain, juvenile trout, depth only, 1.0 to 0.5 m rises and 0.10 m minimum passage depth. The 1 m and 10 m scenarios flag 41.82 and 18.52 ha respectively as newly isolated. Neither result counts fish.

## Version 1.8 | Restoration screening and cut-and-fill

Choose a station and apply its reach settings, then open the restoration screen below the reach map. The 20-reach comparison always uses the same baseline of 0.5 m rise, 20 m nominal width and 0.5 m maximum cut. It ranks the area of formerly isolated low cells that become connected. A zero can mean no eligible site, no feasible straight path, or insufficient excavation.

**Automatic opening.** Select the largest isolated patch that could connect at twice the rise to the original connected component. Find its shortest straight line to that component. Skip paths longer than 200 m or crossing missing terrain. Buffer the raster line by half the requested width. Within this strip, lower ground only where above 5 cm below the trial surface, by no more than the cut limit. The grid discretizes width. This is a heuristic, not an optimization.

**Manual grading.** Drag a rectangle on the original reach map, then assign it as cut or fill. Assign a second non-overlapping rectangle for combined grading. A manual cut lowers eligible cells uniformly. Fill raises them uniformly. The channel seed cells and missing terrain are excluded. Selecting a new reach trial clears edits. Verify footprints in the change GeoTIFF because the preview is downsampled.

**Comparison.** River Architect surface_volume integrates the signed modified-minus-existing elevation difference against zero on a triangulated surface. Fill minus excavation is positive for net import. There is no detection threshold, bulking, side-slope treatment or cost estimate. Triangles touching NoData are excluded. The GeoTIFF is in metres, NAD83 UTM 19N, NoData -9999. Negative values mean cut. Connectivity is recomputed from the changed terrain with the original trial surface and seeds. Gross gain includes newly lowered cells. Reconnected area excludes cells originally above the water level. Net change subtracts losses.

**Resolution sensitivity.** At Reach 4, the 1 m default trial reconnects 23.29 ha but the 10 m trial reconnects 0.50 ha. These independent searches can select different paths. No 1 m bankfull transect in that reach passes the margin test at the default rise. Verify drainage structures, elevation, substrate, ownership, permitting and field hydraulics before considering any site. The model cannot identify artificial barriers or establish restoration feasibility.

## Version 1.7 | Reach bankfull scenarios and floodplain connectivity

Choose a station and a trial rise above the center cell. Apply to selected reach updates that reach and the selected section. The comparison table and 20 reaches CSV retain the last applied rise and section mode for each reach until the session ends. Changing reaches does not restore the input controls. Check the values before applying. Each reach starts at 0.5 m and adaptive sampling. The individual reach CSV includes all its transects and margin flags.

* The 199 stations are assigned to 20 downstream reaches, with boundary stations assigned to the reach starting there. fluvgeo geometry is summarized by medians over sections with dry margins. Hydraulic depth is area divided by sampled width. Flood width and entrenchment require dry margins at twice the rise. Review usable counts before comparing reaches. A single section may determine a median.
* Each valid terrain cell belongs to the reach of the nearest 10 m centerline sample. Reference elevation at that sample is interpolated between section center cells 100 m apart, holding the outermost reference constant beyond the first and last stations. Adding the reach rise or twice that rise produces the two trial surfaces. The input is a scenario, not an automated bankfull identification.
* River Architect disconnected_mask uses four neighbors and wet cells touched by the mapped centerline as targets. Reach boundaries, the DEM mask and terrain barriers block paths. At both levels the calculation includes the channel. Added area is the increase in connected area. Reconnected area is the subset that was low but isolated at the lower level. The map is sampled for display. Area totals use all cells exactly once per level, unlike the separate local volume windows.
* This is a terrain screen. A generalized centerline, DEM water surfaces, bridges, clipped margins and omitted connections outside each reach can distort the results. No water routing, storage or continuity between reaches is modeled. Coarse edge cells cover a different total area than the 1 m grid.

Build checks create bankfull.csv with the default 20 scenarios. The existing 1 m instructions also generate these summaries.

## Version 1.6 | Shear stress, stream power and sediment mobility

Set the trial rise, flow, D84 and critical Shields number, then calculate. Results CSV includes all inputs and outputs for the selected section. The browser does not infer a rating curve, measured grain size or observed discharge. The defaults (0.5 m rise, 10 m³/s, 16 mm D84 and 0.045 critical Shields) illustrate sensitivity only.

* Pinned fluvgeo shear_stress uses hydraulic depth (area / sampled width) and the fractional DEM slope as an energy slope proxy. The adapter converts its specific-weight output from lbf/ft² to Pa. stream_power uses the model_measure branch with SI discharge and upstream gravity of 9.8 m/s². Stream power is W/m of channel and unit power is W/m². Nonpositive slopes leave these slope-dependent outputs blank.
* River Architect shear.calculate_taux uses Q / area, hydraulic depth, D84 in metres, gravity of 9.81 m/s² and a sediment/water density ratio of 2.68. Velocity shear equals 1,000 times squared shear velocity in SI. The dimensionless mobility ratio is Shields stress for D84 divided by the user threshold. This resistance calculation does not use DEM slope. The two shear values can diverge, particularly with backwater or inconsistent stage and flow.
* Results depending on geometry are unavailable where dry margins fail. Total stream power can still be computed with a positive slope and assumed flow. Total area can include disconnected depressions. A threshold crossing is a screening result, not evidence of transport.
* Build checks write hydraulics.csv for all 199 stations. At default conditions 82 sections on the 1 m grid were resolved and zero met the threshold. On the 10 m grid 86 were resolved and three met the threshold. The eligible sets and sampled areas differ between grids.

## Run

From the repository root with Docker Compose v2 installed, run `docker compose up --build`. Open [the local lab](http://127.0.0.1:3838). Use `docker compose down` to stop it. Building requires internet access to Debian and GitHub. The running application uses local data.

The default build uses the [expanded 10 m corridor](../CORRIDOR.md). Choose a distance downstream of US 1 in metres, set a height above the center cell, then calculate. Use the CSV button for section coordinates and the trial plane.

## Integration inventory

* [fluvgeo](https://github.com/FluvialGeomorph/fluvgeo/blob/89eb1b8fe0e1bab2f5b21bdc098c66c1184c26d3/R/xs_geometry.R) supplies unchanged xs_geometry and xs_metrics functions. The image sources these files with assertthat. The adapter also supports an existing full fluvgeo installation. The full package and its wider GIS dependencies have not been validated.
* [River Architect](https://github.com/RiverArchitect/riverarchitect/tree/23d1531ea13f188873259d5df7e63936f176d4c8/src/riverarchitect) supplies raster.read, raster.cell_size raster.label_regions, raster.disconnected_mask and volume.surface_volume. Original Python modules run during terrain preparation and at each calculation. No desktop GIS or habitat workflows are included.
* HydroGeoFetch, RegionalCurve and pyflwdir have not been connected to this prototype. The existing Version 1.4 browser tools remain separate.

## Adaptive sections and centerline estimates

Use the checkbox for adaptive or fixed sampling. Both begin at 50 m per side where terrain permits. Each adaptive end advances independently until the last 10 m of samples are above the flood-prone trial. Stop at missing terrain, another centerline crossing or 500 m per side. The underlying coverage still limits the sections. The River Architect square stays fixed. Inspect geometry before use, since adjacent sections can overlap.

The new reach.py adapter samples the mapped centerline every 10 m. The 20 reaches start at US 1, run for 1 km each and end with a shorter reach at County Street. Positive slope denotes a downstream fall from a least-squares fit to valid DEM elevations. The full 19.978 km line has a 10.986 km endpoint chord and a sinuosity of 1.818. The 1 m DEM slope estimate is 0.0425%. Bridge decks, water surfaces and centerline alignment affect this estimate.

These centerline methods are independent of fluvgeo's bankline-based meander functions. Gaussian smoothing (30 m sigma) precedes signed curvature estimation. Peaks must have absolute curvature of at least 0.003 per metre, prominence of 0.002 per metre and 100 m spacing. Consecutive same-direction turns retain the strongest peak. Each of 72 overlapping triplets uses the outer apex chord as wavelength and the middle apex distance to that segment as offset. Radius is reciprocal absolute curvature at the middle apex, with +1 indicating a left turn downstream. Coordinates are NAD83 UTM 19N. Results depend on scale and are not surveyed bank-to-bank widths. The map displays the triplet nearest the selected section.

## Flood-prone geometry and connectivity

The default transect is 11,500 m downstream of US 1. The selected rise is a trial bankfull offset above the center cell. Both elevations use fluvgeo's 100 ft detrended reference. The flood-prone plane uses twice the rise. Width divided by hydraulic depth uses width squared divided by area. Entrenchment is flood-prone width divided by trial width. The results CSV leaves a ratio blank unless both ends have 10 m of dry samples at the relevant plane. Unused metadata fields carry the text "unknown" because xs_metrics drops incomplete rows.

River Architect connects below-plane cells to the submerged center cell by shared edges. A region cut off by the local window can connect outside it. Cell counts include edge samples and are distinct from the triangulated area. Isolated low areas are potential depressions, without evidence of ponding or fish stranding.

With a 0.5 m trial rise the fixed and adaptive counts passing the higher plane test were 19 and 66 on the 1 m grid and 15 and 61 on the 10 m grid. The 1 m grid showed isolated lows in 71 windows, versus 27 on the 10 m grid. Windows can overlap. These counts describe sampled windows and depend on resolution.

## Data and checks

The preparation script validates the known Ipswich grid and mask, then samples 199 transects at 100 m intervals, beginning 100 m downstream. The transect normal uses a 40 m chord. Each transect is sampled at the raster spacing. The local reference is the center cell. The adapter converts DEM heights to feet for fluvgeo while preserving station distances in metres. Required but unused survey fields are marked unknown. Width uses wet sample count times spacing and can exceed transect length. The River Architect calculation covers a separate north-up 100 m square, omitting triangles that touch missing data. It is a below-plane volume, not a routed flood or a cut-and-fill estimate.

Docker builds run a flat surface test, positive area and volume checks, cross-engine plane consistency, and Shiny interaction tests. A 0.5 m offset is used for the transect checks. The 1 m and 10 m terrain surfaces each use their own center cell, so absolute elevations can differ.

To repeat the test on the full 1 m raster, place the original expanded_1m.tif in the repository root and build the normal service first. Run the following from that root in a POSIX shell. The large raster stays outside the container image used by this command.

```sh
docker compose run --rm -v "$PWD/expanded_1m.tif:/data/full.tif:ro" -e IPSWICH_DATA=/tmp/full ipswich sh -ec 'python3 terrain.py /data/full.tif ipswich-corridor.geojson /tmp/full && Rscript check.R && python3 restoration.py /tmp/full && python3 fish.py /tmp/full && python3 life.py /tmp/full && Rscript server-test.R'
```

The branch CI uses a standard public Linux runner and publishes no image. The service is intended for a trusted local user. A shared online deployment would require a separate decision about hosting and resource limits.
