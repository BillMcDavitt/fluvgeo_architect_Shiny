# FluvGeo Architect 1.4 | Functionality review

The public [workbench](https://billmcdavitt.github.io/fluvgeo_architect_Shiny/) runs JavaScript in the browser. The optional app.R is a small Shiny cross-section comparison. Neither upstream package is running on GitHub Pages.

## How much is implemented?

The review compares the published 1.4 workflows with the upstream public interfaces. The new corridor is a data preset. A one-off GIS preparation step does not count as an implemented application feature. A partial match means a user can do part of the task. It does not establish numerical equivalence. No automated upstream parity suite was run.

## fluvgeo

The reviewed [NAMESPACE](https://github.com/FluvialGeomorph/fluvgeo/blob/main/NAMESPACE) lists 206 exports. Many relate to validation, provenance, plotting, and variants of one task. The browser documentation identifies two direct methodological adaptations, [xs_geometry](https://github.com/FluvialGeomorph/fluvgeo/blob/main/R/xs_geometry.R) and [xs_metrics](https://github.com/FluvialGeomorph/fluvgeo/blob/main/R/xs_metrics.R). Counting these as two complete ports or dividing by 206 would misrepresent the scope.

| Workflow group | Browser coverage | Important gaps |
|---|---|---|
| Study area and reach selection | Partial. Draw and import a polygon or reach and export GeoJSON. | Persistent study context, reach ownership, split/merge history and full CRS review |
| Terrain acquisition | Partial. USGS DEM retrieval, clipping, hillshade and GeoTIFF. | General tile mosaics, transformation review, hydroflattening, cutlines and survey manifests |
| Drainage network construction | Absent. Displaying existing flowlines is separate. | Watershed extraction, synthetic network and junction validation |
| Profiles and section layout | Partial. Stationing, perpendicular lines, DEM sampling and reversal. | Section layout conflict review, multi-reach reconciliation and bankline validation |
| Survey geometry and bankfull | Partial. Waterline integration, channel crossings, width, depth, area, ratios, flood-prone width and sensitivity. | Full classification and L1/L2 survey conventions. The linear fit differs from the source smoothing procedure. |
| Detrending and floodplain analysis | Partial. Linear REM and exploratory depth and extent. | Supported reference fitting and full floodplain volume workflow |
| Regional comparisons | Partial. Separate RegionalCurve port and comparisons. | End-to-end fluvgeo regional metrics and report pipeline |
| Planform geomorphology | Absent | Bend radius, meander wavelength and width, valley slope and sinuosity analysis |
| Hydraulic forces | Absent | Shear stress and stream power |
| Repeat surveys and formal reports | Absent | Survey-to-survey change analysis, geodatabase workflows and Level 1–3 reports |

This grouping finds partial overlap in six of ten broad task groups. The grouping is editorial and is not a percentage of software implemented.

## River Architect

The [upstream module table](https://github.com/RiverArchitect/riverarchitect#whats-in-the-box) lists 16 entries. The closest direct adaptation is [volume_assessment](https://github.com/RiverArchitect/riverarchitect/blob/HEAD/src/riverarchitect/volume_assessment.py). The browser differences two section profiles and extends them along an assumed length. River Architect supports surface-based calculations. Quantities can diverge where terrain changes along the reach.

| Source modules | Workbench comparison |
|---|---|
| raster, preprocessing | Partial overlap in terrain handling, detrending and assumed levels. No general raster algebra, hydraulic condition preparation or morphological-unit classification. |
| condition, shear | No condition-folder engine or Shields calculations. |
| lifespan, maxlifespan | No feature design lifespan or best-feature optimization. |
| sharc, stranding, recruitment | No biological suitability, fish stranding risk or seedling recruitment model. The connectivity map alone cannot diagnose stranding. |
| volume, volume_assessment | Section-based cut and fill only. No triangulated-surface integration or paired-DEM earthwork workflow. |
| mapping | 4K PNG and GIS outputs. No automated QGIS atlas or multipage layout workflow. |
| config, units, gui, tools | Independent browser controls, display conversions and basic NoData handling. No desktop integration or GIS conversion utilities. |

## What comes from elsewhere?

HydroGeoFetch inspired the USGS station search. Regional hydraulic geometry uses the separate RegionalCurve equations. The live gage connection, January playback, wet-period counts, connectivity and browser exports are workbench functionality. They do not establish coverage of the upstream restoration or habitat modules.

## Priority before restoration design

Inspect channel alignment and section orientation, then divide the corridor into reaches with similar slope and control structures. Verify vertical datum and local water levels before mapping inundation. A single gage and one straight longitudinal trend cannot establish flood levels over the full corridor. For restoration quantities, the next major capability gap is spatial differencing of matched existing and proposed terrain surfaces.
