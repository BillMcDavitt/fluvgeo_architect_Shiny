# FluvGeo Architect

[Open the workbench](https://billmcdavitt.github.io/fluvgeo_architect_Shiny/)

## Version 1.5.1 | Lower 48 study areas

Search for a river and state, address, decimal latitude and longitude or USGS station number. Use **Lower 48 overview** to start over. Export your selection first. Place search uses the US bounding box and returns the first match. Check the map before proceeding.

At zoom 9 or closer, blue-and-white quartered circles identify USGS stream sites reporting a numeric discharge or gage height in the last 48 hours via [latest continuous observations](https://api.waterdata.usgs.gov/ogcapi/v0/collections/latest-continuous). A delayed sensor can disappear. This is a recent-reporting indicator, not a formal determination of operating status. Purple circles in boundary searches include historical records. Map extent and search terms are sent to the corresponding data providers.

At zoom 13 or closer click the upstream and downstream positions on blue lines. Pan along longer reaches, allowing segments to load. Routing uses shared vertices on loaded lines and the shortest connecting path. It cannot infer direction or reliably resolve braids. Check the orange reach. Draw a reach or select a single segment as an alternative.

**Adapt to valley terrain** automatically requests a USGS [3DEP elevation image](https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer) for the reach plus a margin. Estimate boundary also works on imported continuous lines or the optional Ipswich corridor. The screening model supports 10 m to 40 km reaches. Roughly every 60 m (up to 461 sections), it estimates local slope over a window extending about 250 m in each direction. It scans each side separately until three consecutive samples rise more than 1.5 + 2.5 / (1 + absolute slope / 0.003) metres above the local median centerline elevation. Broad low ground within 0.5 m of that elevation increases the margin on both sides. This is a proxy, not measured bankfull channel width. Five-section median widths are limited to 50–1,000 m per side. Overlapping rounded strips form the outer boundary, including enclosed islands. Rose sections reached missing terrain or a width limit. The DEM may show water, roads and bridges. Check for omitted floodplain or neighboring valleys. These are adjustable study boundaries, not flood predictions. Edit, draw a polygon or choose Fixed width to override. Select Get terrain for analysis after reviewing the boundary.

**FEMA flood zones (NFHL)** displays FEMA's [Flood Hazard Zones layer 28](https://hazards.fema.gov/arcgis/rest/services/public/NFHL/MapServer/28) at zoom 13 and closer with its published legend. The service receives the visible tile locations. No FEMA geometry is incorporated into the terrain calculation or exported polygon. Use the [Map Service Center](https://msc.fema.gov/portal/home) to confirm coverage and effective mapping.

The default terrain resolution is approximately 10 m. Single-tile and size limits remain. Hydrology, gage-linked inundation and event playback retain their Ipswich data. Selecting a gage changes map location only. Regional equations still require local applicability checks.

[Preserved Version 1.4 source](https://github.com/BillMcDavitt/fluvgeo_architect_Shiny/tree/archive-v1.4)

## Version 1.4 review and terrain example

[Repository comparison](REVIEW.md) · [Ipswich corridor data and methods](CORRIDOR.md)

In Study area select **US 1 to County Street → Get terrain** for a 12.41-mile overview. The original gage example remains the default.

## Version 1.4 · Floodplain connectivity and frequency

Ipswich River near USGS 01102000 · January 2024 UTC

Use Study area → Get terrain, review the assumed zero and enable Link slider. Choose a January 2024 map and select a cell for details. Playback animates connectivity. Monthly maps use all 2,976 quarter-hour observations regardless of playback speed.

* Connectivity classes are 0 above level, 1 isolated low ground, 2 connected. A path must share cell edges with other low cells and reach a submerged centerline sample within the clipped DEM. Isolated areas might connect outside this boundary or through unmapped culverts.
* Activation is the lowest January gage height at which a cell connects, in feet for GeoTIFFs. The threshold lies at or below this observed height. Continuous connection at the lowest reading (3.93 ft) leaves the lower bound unknown.
* Frequency is the percentage of January readings connected. A wet period starts at a dry-to-wet transition or a wet first observation. A single dry sample separates periods. These measures do not establish return periods or independent floods.
* Monthly rasters use 0 for never connected and all rasters use −9999 for missing terrain. The river channel is included. The model applies a uniform offset to a fitted surface and assumes a gage zero of 19.83 ft NAVD88 by default. Check against field conditions.

## Version 1.3 · January 2024 depth and duration

Choose **Study area → Get terrain**, review the assumed zero and enable **Link slider**. Choose **View flood hydrograph** and use **January 2024 map** above the map. Select a cell to inspect its value. Scrubbing or playing a monthly summary switches to depth at the current observation.

* **Depth at selected time** subtracts the DEM from the fitted water surface in connected cells. **Maximum depth** uses the highest observed stage, since all cells share a uniform offset and connectivity increases with stage.
* **Total inundation hours** uses all 2,976 January UTC observations regardless of playback speed. Each connected observation counts for 0.25 hours (744 hours possible). Separate wet periods add together. Cells activate at the lowest level that connects them by four neighbors to a submerged channel sample. Equality counts as wet. The slider and hydrograph marker show the peak for context.
* The layer button exports Float32 GeoTIFFs in metres or hours with zero for dry cells and −9999 outside the mask. The original REM export stays unchanged. PNG legends follow display units.

Results include the channel. Depth is above the mapped DEM surface, which can include water. Actual submerged bed depths, floodplain storage, drainage delays and hydraulic routing are not represented.

## Version 1.2 · January 2024 flood playback

For the Ipswich example choose **Study area → Get terrain**. Review the assumed zero, enable **Link slider** and choose **View flood hydrograph**. Press **Play flood** to animate the blue inundation overlay. Click or drag on the graph, jump to the monthly peak, or use arrow keys on the time slider. The PNG captures the current mapped frame and its UTC time.

The hydrograph uses 2,976 stored USGS 01102000 gage heights at 15-minute intervals. Playback advances by 15 minutes, 1 hour, 3 hours (default) or 6 hours per frame, always including the monthly peak and last reading. Each frame recalculates the footprint from observed stage and the assumed zero. The mapped extent is modeled, with no hydraulic routing or floodplain storage between frames. The rating estimate uses a later curve. Manual edits and live refresh stop playback.

## Version 1.1 · Latest USGS observations

Open **Study area → Get terrain → Relative elevation & inundation**. Review the assumed zero, check **Link slider**, then choose **Get latest USGS data & map**. Repeat to refresh. The browser requests [latest continuous observations](https://api.waterdata.usgs.gov/ogcapi/v0/collections/latest-continuous/items?f=json&monitoring_location_id=USGS-01102000&limit=100) for USGS-01102000. No key or installation is needed. USGS service limits and outages may interrupt refresh.

Stage (00065) shifts the fitted surface using the assumed zero. Reported discharge (00060) is displayed independently of the stored rating estimate. Check both UTC timestamps, qualifiers and provisional status. A missing stage or one older than two hours leaves the map unchanged. This age cutoff is a workbench choice. Missing discharge does not prevent stage mapping. Manual changes detach the map from the observation. The PNG records the linked readings. The REM GeoTIFF remains independent of the water level. This is a terrain scenario, unsuitable for emergency decisions.

## Version 1.0 · Ipswich gage link

Choose **Study area → Get terrain → Relative elevation & inundation**. Review the assumed gage zero in Hydrology (initially 19.83 ft NAVD88). Check **Link slider** to see stage and estimated flow as you move the slider. Enter a stage or discharge and choose **Apply to map**, or choose **Map observation** for a recorded January 2024 height. The initial selection is the monthly maximum. The observations and provisional rating are bundled snapshots.

The nearest sampled station must be within 100 m of USGS 01102000. Confirm the correct channel and vertical datum independently. Stage in feet equals (fitted station elevation + slider offset in metres) / 0.3048 minus assumed zero in feet. A uniform offset shifts the fitted surface across the DEM. The tool interpolates rating 35 in either direction from 2 to 10.7 ft without extrapolation. For 0.01 ft³/s it uses the lower of the two tabulated stages. An observed stage paired with this later rating does not reconstruct historical discharge or flood extent. Changing the zero or regenerating profiles disconnects the link.

## Version 0.9 · Relative elevation and inundation

In Study area choose **Get terrain** for the Ipswich reach near 01102000. Generate profiles if needed. Scroll to **Relative elevation & inundation**. Move the slider to compare channel-connected area with all low ground. For a print select Relief only and a color scheme, edit the title and download a 3840 × 2160 PNG. The original palettes draw inspiration from [Dan Coe’s 4K Rivers](https://dancoecarto.com/4k-rivers). No artwork is bundled.

The Float32 GeoTIFF is DEM elevation minus the linear longitudinal trend at the nearest sampled station, in metres, with the DEM grid and mask. Connectivity starts at all eligible sampled centerline cells and uses four neighbors. Geographic grid areas use local metre approximations. The threshold is independent of the bankfull trial. Gage linking is optional. This screening model omits flow dynamics, culverts and backwater effects. Check the selected line and profile before interpreting results.

## Version 0.8 · Bankfull sensitivity

Open **Sensitivity → Get terrain and run** for the Ipswich example. For other sites, generate profiles in Study area first. The default run tests 39 heights from 0.10 through 2.00 m in 0.05 m steps above the fitted DEM trend. Choose 5–201 heights with a positive step. The final height is the last full step inside the range. Reduce the number of samples for very large reaches.

* Choose a section and plot. The solid curve shows one section and the dashed curve shows the median of available sections at each height. The denominator can change. Review width, flow area, hydraulic depth (area divided by width), width/depth, widening rate, entrenchment and regional difference. Inspect with a click or the slider. **Apply to bankfull scenario** sets the reach-wide offset and opens the selected profile.
* Widening is a centered difference in connected width divided by the change in trial height. Only positive interior local maxima with valid neighboring rates are marked. The strongest peak is a screening clue. A flag marks newly connected terrain below the previous trial waterline. Abrupt changes can reflect a side depression, geometry noise or a floodplain bench. Check the profile and repeat with finer heights.
* Near Ipswich the regional measure averages absolute percentage departures in width, hydraulic depth and area using the selected Massachusetts or Northeast equations at 125 mi². These are related quantities. The smallest discrepancy is not a calibrated probability. Values at a range boundary deserve additional review.
* At the nearest section within 100 m of USGS 01102000, use **Review gage zero** to enable the exploratory rating check. Stage and discharge stay blank without an assumption. Annual peak counts compare against the 95 recorded peaks. Read the datum, regional and regulation limitations below.
* The section CSV includes every trial, status and candidate flags. The reach summary reports medians and counts per metric plus available gage estimates. Heights are above trend, elevations are absolute and units follow the display selector. Missing cells remain blank.

At XS 12 the default Massachusetts comparison gave a closest match at 0.70 m and strongest widening at 1.65 m. At 0.01 m steps the widening occurred near 1.68 m. The DEM shows a newly connected low area. These heights require field interpretation.

## Version 0.7 · Regional hydraulic geometry

Choose **Regional curves** to view regional estimates immediately. To compare the Ipswich terrain scenario, first select **Get terrain** in the default study area. **Compare regional curves** links from the bankfull panel. The input is the [USGS 01102000 upstream area](https://waterdata.usgs.gov/monitoring-location/USGS-01102000/) of 125 mi², independent of the terrain polygon. Exploring another basin area pauses station-specific comparisons. Use **Use Ipswich area** to restore them.

The browser ports the CC0 [RegionalCurve RHG function](https://github.com/FluvialGeomorph/RegionalCurve/blob/9720c1cf3fd86bfb9292a42b1a0fd45f9dcf58c6/R/RHG.R) and uses nine [published coefficient rows](https://github.com/FluvialGeomorph/RegionalCurve/blob/9720c1cf3fd86bfb9292a42b1a0fd45f9dcf58c6/data-raw/regional_curve_equations.csv) from version 2026.12.11. Each dimension equals intercept × area^slope in US customary units. The optional R Shiny companion directly calls RegionalCurve::RHG for Massachusetts when installed. The website requires no R installation.

* Massachusetts, Bent & Waite (2013), 33 sites, 0.60–329 mi². Primary screening comparison.
* Northeast (Appalachian Plateau, New England, Piedmont, Valley and Ridge), Bent & Waite (2013), 334 sites, 0.1–396 mi².
* New England, Faustini et al. (2009), 45 sites, 1–250 mi². Width only.

The log-log chart plots each curve over its tabulated range. Width, mean depth, area and discharge are independently fitted. Differences are 100 × (local / regional − 1). Geometry uses the nearest generated section within 100 m and the medians of valid sections. No-data values remain blank. The rating comparison interpolates stage from discharge on provisional rating 35. Gage-derived scenario discharge remains blank unless you explicitly enable the assumed gage zero under **Hydrology → Rating & bankfull**. The CSV includes the model, trial height, assumption, units and available comparisons. The empirical 2-year peak and the 95 observed annual peaks provide separate context.

Review [USGS SIR 2013–5155](https://pubs.usgs.gov/sir/2013/5155/) for land use, slope, regulation and other limitations. Ipswich peak records carry code 5. Local applicability and actual bankfull elevations require field review.

## Version 0.6 · Hydrology at Ipswich River near Ipswich, MA

Select **Hydrology** to inspect the example without downloading terrain. The tab stays tied to [USGS 01102000](https://waterdata.usgs.gov/monitoring-location/USGS-01102000/) when the map moves. The unit selector changes plots and exports. Move the pointer over a plot or use its slider to read individual observations. The site includes the following USGS snapshots in ipswich.js.

* [Daily mean discharge](https://api.waterdata.usgs.gov/ogcapi/v0/collections/daily/items?monitoring_location_id=USGS-01102000&statistic_id=00003&datetime=2015-10-01/2025-09-30&limit=5000&f=json&parameter_code=00060), water years 2016–2025. All 3,653 daily values are approved, including 111 qualified as estimated and eight zeros. The calendar date is the USGS observation date.
* [Gage height](https://api.waterdata.usgs.gov/ogcapi/v0/collections/continuous/items?monitoring_location_id=USGS-01102000&parameter_code=00065&limit=10000&f=json&datetime=2024-01-01T00:00:00Z/2024-01-31T23:59:59Z), January 2024 UTC. 2,976 approved 15-minute values. Daily flow and gage height have independent date controls, with fresh requests of up to 4,000 days or 31 days respectively. Missing data are omitted. Partial paginated responses are rejected. Exports preserve approval and qualification information.
* [USGS annual peaks](https://nwis.waterdata.usgs.gov/nwis/peak?site_no=01102000&agency_cd=USGS&format=rdb) retrieved December 29, 2026. One peak per water year, 1931–2025. All 95 carry code 5 (unknown influence of regulation or diversion), four also have code 2 (estimated). Associated stages can be absent. Peak codes are included in CSV.
* [Shift-adjusted rating 35](https://api.waterdata.usgs.gov/stac-files/ratings/USGS.01102000.exsa.rdb), December 21, 2026 snapshot. Uses the expanded stage and discharge columns directly with linear interpolation between adjacent entries from 2.00 to 10.70 ft. No second shift is applied. The rating is provisional and may change. It is not an official historical reconstruction or a real-time forecast.

Daily duration and peak frequency use descending plotting positions p = rank/(n+1). Ties occupy consecutive ranks. Q10, Q50, Q90 and the 2-, 5-, 10-, 25- and 50-year peaks interpolate linearly in p, with T = 1/p for annual peaks. The 100-year estimate exceeds the empirical range. Do not use these descriptive results for engineering design or flood warnings.

Use **Get terrain** in the Ipswich example, then **Compare with gage** under Bankfull scenarios. The closest generated section center within 100 m is used only if both bank crossings exist. Check horizontal and vertical alignment independently. The USGS gage/land-surface altitude (19.83 ft NAVD88) is an editable assumption about zero, not an independently verified datum transfer. After opt-in, the app subtracts that zero from scenario elevation and looks up hypothetical discharge. Exceedance percentages count observations at or above the threshold in each displayed series independently. Instantaneous peaks, gage readings and daily means represent different time scales. The tool does not verify bankfull stage.

## Version 0.5 · Bankfull scenarios and units

Start with **Get terrain**, then scroll below River profiles to **Bankfull scenarios**. The Ipswich starting scenario is 1 m (3.28 ft) above a least-squares line through the centerline DEM profile. This is a trial height, not observed bankfull stage. Use the slider, inspect individual sections, toggle detrending and download the reach CSV. Review apparent benches against field and hydraulic evidence. The widening check reports the change in connected width between 0.1 m below and above the candidate.

The browser implementation adapts [fluvgeo xs_metrics](https://github.com/FluvialGeomorph/fluvgeo/blob/main/R/xs_metrics.R) (CC0). The fitted line replaces fluvgeo's smoothed detrending reference. Heights are measured from zero relative to the fit. Flood-prone elevation is trend plus twice the candidate offset. Interpolated crossings bound only the wet span connected to station zero. Area integrates linear segments. Mean depth is area/width, W/D is width/mean depth, ER is flood-prone width/bankfull width. Maximum depth refers to the lowest connected DEM point. This is not an exact reproduction of fluvgeo station-count geometry. The independent survey tool sums all wetted spans at the transferred stage.

Missing terrain, dry centers and missing bank crossings exclude sections from geometry medians. A truncated flood-prone span excludes only its width and ER. CSV blanks indicate unavailable results. For the 1 m Ipswich grid and default scenario, 21 of 23 sections support bank metrics and 18 support ER.

**Display units** converts the existing measurements across map, plots, controls, CSV exports and survey calculations. Internally the workbench retains metric values. GeoTIFF source elevations remain metres and GeoJSON coordinates remain longitude/latitude. Select CSV source units before opening a survey. The header toggle converts the displayed survey independently.

## Version 0.4 · Automatic river profiles

Select **Get terrain** and scroll to **River profiles** beneath the map. The Ipswich example selects USGS NHD via Esri segment 2015332 when available. If needed, select a blue line, import a reach, or draw a centerline in your preferred station order. Click the last vertex again to finish. To change the defaults of 25 m spacing and 120 m full section length, edit either field and select Generate.

* Click the longitudinal plot or a purple map transect to select a section. The dashed line on the long plot marks its station. The cross-section plot uses signed offset with positive values to the left looking along the line. Line order does not establish flow direction. Reverse direction changes the origin and orientation.
* Open in Cross sections replaces the current survey with a metric snapshot of one complete section. The water slider is a scenario, not an observed stage. Reopen a section after changing terrain to update that snapshot.
* Download the longitudinal CSV, combined section CSV, or WGS84 GeoJSON lines for GIS. Blank elevations indicate missing terrain. Transect endpoints retain the requested length even outside the polygon. The GIS export is a collection of lines for external use, not a single-reach import.
* Profiles use the longest consecutive run of valid centerline samples, measured in UTM or an approximate local metric plane for the geographic grid. Elevations use the containing pixel at 1 m or approximately 10 m intervals. Sections use a local chord perpendicular, with half-window bounded by the sample interval and 15 m. At tight bends inspect transects for intersections. Section spacing is independent of DEM resolution. At most 251 sections and 300,000 sample intervals are supported.
* The default 1 m Ipswich test yielded 550 m, 23 sections and 22 with full coverage. The first had 41 missing samples. The model can show water, vegetation artifacts or structures. It cannot establish submerged channel geometry, bankfull stage or a surveyed bed slope.

## Version 0.3 · Ipswich River terrain

The example polygon covers approximately 20 ha around [USGS 01102000](https://waterdata.usgs.gov/monitoring-location/USGS-01102000/) in Ipswich, Massachusetts. This is an illustrative boundary, not a delineated watershed. Draw or import a different boundary before retrieval if needed.

1. Choose 1 m or ~10 m and select **Get terrain**. The browser reads a window of a public USGS 3DEP GeoTIFF via GeoTIFF.js and proj4js. The 1 m catalog uses the National Map products API and includes an Ipswich fallback from MA_CentralEastern_2021_B21. The coarser option uses the current 1/3 arc-second grid.
2. Switch between shaded elevation, plain elevation, hillshade and hidden. The hillshade uses northwest lighting at 45 degrees. The map preview approximates reprojection using three corners. Keep the GeoTIFF for GIS analysis.
3. **GeoTIFF ↓** exports original Float32 elevation values in metres, with the source horizontal EPSG code and grid. Cell centres outside the polygon and missing cells are −9999. Display settings do not change exported data. Verify vertical datum against source metadata before combining with surveys. Terrain does not measure submerged channel bathymetry or gage stage.

Limits include one covering tile, 4 million cells and 4096 pixels per dimension. For larger sites simplify or split the boundary or use ~10 m. Changing the boundary or resolution clears the result. Tile and site requests share the area extent with public providers.

**Find USGS stream sites** adapts [HydroGeoFetch get_nwis](https://github.com/DOI-USGS/hydrogeofetch/blob/HEAD/R/get_hydro.R) bounding-box lookup to the USGS Water Data API and filters up to 100 returned stream sites by polygon. Sites may be historical. The optional R Shiny app calls hydrogeofetch::get_nwis directly with an exported polygon when the host has hydrogeofetch and sf installed. HydroGeoFetch does not provide the area DEM. The static site uses browser code.

## Map and survey tools

Open Ipswich examples or enter an address or decimal latitude, longitude. Switch between streets, imagery and USGS topo. At zoom 13 or closer, click two points on the blue network or select a segment in the list. The orange reach stays selected as you pan. Choose None to remove it.

Draw a rectangle by dragging, or click polygon corners and close on the first vertex. Edit handles change the approximate area. Export before reloading. Import accepts a WGS84 GeoJSON polygon without holes and/or one LineString or MultiLineString, up to 2 MB. Drawing a new boundary replaces the old one. Reach selection exports the entire segment, without clipping to the boundary. The survey is independent of the map.

Leaflet and Leaflet.draw load from unpkg. Map requests share the visible extent with providers. Address searches use OpenStreetMap Nominatim. Streams use [USGS NHD via Esri](https://services.arcgis.com/P3ePLMYs2RVChkJx/arcgis/rest/services/USA_Detailed_Streams/FeatureServer/0) with a [USGS fallback](https://hydro.nationalmap.gov/arcgis/rest/services/nhd/MapServer/6), up to 400 features per view.

Select Cross sections for survey analysis. Slider increments use 0.1 through 10 units of relief, 0.5 above 10 through 50, and 1 above 50. Sections below 0.5 use finer steps. These thresholds use the selected display units.

Move the water elevation slider on the synthetic survey, select Cut & fill, then export results. The public app runs entirely in the browser. No installer or account is needed. GitHub Pages publishes index.html from main.

## Use a survey

Provide a plain CSV with station,elevation or station,elevation,proposed as the header. Use 2–10,000 numeric rows in increasing station order, under 2 MB. Select feet or metres for all columns and reach length. Use one vertical datum. The header converts displayed values. Review the example CSV in the app.

## Methods and limits

* [fluvgeo](https://github.com/FluvialGeomorph/fluvgeo/blob/main/R/xs_geometry.R) (CC0) inspired the positive-depth integration. The app clips straight segments at the waterline, includes isolated depressions, and integrates trapezoids. Its wetted width and area-weighted mean depth differ from station sampling. Water level is a user scenario, not an automatic bankfull determination.
* [River Architect](https://github.com/RiverArchitect/riverarchitect/blob/HEAD/src/riverarchitect/volume_assessment.py) ([BSD terms](RiverArchitect-LICENSE.txt)) informed the proposed-minus-existing differences. The section is extruded over the entered length. This is a screening estimate, not the full triangulated DEM algorithm. Positive net means fill.
* These are browser adaptations. No upstream packages run on Pages. PyFlwDir is a future integration. Validate against independent surveys and reference software before design use.

## Development

Open index.html or run `node test.cjs` for numerical and input checks. The optional [R Shiny companion](app.R) compares integrated and station-sampled geometry in feet. Run `shiny::runApp(".")` with R and shiny on a separate host. Pages serves only the browser version.
