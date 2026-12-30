# Ipswich River terrain lab

This branch adds a local Docker Compose service. The public Version 1.4 site remains on main. No commercial services, keys, uploads or external hosting are configured.

## Run

From the repository root with Docker Compose v2 installed, run `docker compose up --build`. Open [the local lab](http://127.0.0.1:3838). Use `docker compose down` to stop it. Building requires internet access to Debian and GitHub. The running application uses local data.

The default build uses the [expanded 10 m corridor](../CORRIDOR.md). Choose a distance downstream of US 1 in metres, set a height above the center cell, then calculate. Use the CSV button for section coordinates and the trial plane.

## Integration inventory

* [fluvgeo](https://github.com/FluvialGeomorph/fluvgeo/blob/89eb1b8fe0e1bab2f5b21bdc098c66c1184c26d3/R/xs_geometry.R) supplies unchanged xs_geometry and xs_metrics functions. The image sources these files with assertthat. The adapter also supports an existing full fluvgeo installation. The full package and its wider GIS dependencies have not been validated.
* [River Architect](https://github.com/RiverArchitect/riverarchitect/tree/23d1531ea13f188873259d5df7e63936f176d4c8/src/riverarchitect) supplies raster.read, raster.cell_size raster.label_regions, raster.disconnected_mask and volume.surface_volume. Original Python modules run during terrain preparation and at each calculation. No desktop GIS or habitat workflows are included.
* HydroGeoFetch, RegionalCurve and pyflwdir have not been connected to this prototype. The existing Version 1.4 browser tools remain separate.

## Flood-prone geometry and connectivity

The default transect is 11,500 m downstream of US 1. The selected rise is a trial bankfull offset above the center cell. Both elevations use fluvgeo's 100 ft detrended reference. The flood-prone plane uses twice the rise. Width divided by hydraulic depth uses width squared divided by area. Entrenchment is flood-prone width divided by trial width. The results CSV leaves a ratio blank when either endpoint is wet at the relevant plane. Unused metadata fields carry the text "unknown" because xs_metrics drops incomplete rows.

River Architect connects below-plane cells to the submerged center cell by shared edges. A region cut off by the local window can connect outside it. Cell counts include edge samples and are distinct from the triangulated area. Isolated low areas are potential depressions, without evidence of ponding or fish stranding.

At 0.5 m rise, 49 of 199 sections had dry endpoints at the trial level on each grid. At the higher plane 29 sections qualified on the 1 m grid and 22 on the 10 m grid. The 1 m grid showed isolated lows in 71 windows, versus 27 on the 10 m grid. Windows can overlap. These counts describe sampled windows and depend on resolution.

## Data and checks

The preparation script validates the known Ipswich grid and mask, then samples 199 transects at 100 m intervals, beginning 100 m downstream. The transect normal uses a 40 m chord. Each 100 m transect is sampled at the raster spacing. The local reference is the center cell. The adapter converts DEM heights to feet for fluvgeo while preserving station distances in metres. Required but unused survey fields remain missing. Width uses wet sample count times spacing and can exceed transect length. The River Architect calculation covers a separate north-up 100 m square, omitting triangles that touch missing data. It is a below-plane volume, not a routed flood or a cut-and-fill estimate.

Docker builds run a flat surface test, positive area and volume checks, cross-engine plane consistency, and Shiny interaction tests. A 0.5 m offset is used for the transect checks. The 1 m and 10 m terrain surfaces each use their own center cell, so absolute elevations can differ.

To repeat the test on the full 1 m raster, place the original expanded_1m.tif in the repository root and build the normal service first. Run the following from that root in a POSIX shell. The large raster stays outside the container image used by this command.

```sh
docker compose run --rm -v "$PWD/expanded_1m.tif:/data/full.tif:ro" -e IPSWICH_DATA=/tmp/full ipswich sh -ec 'python3 terrain.py /data/full.tif ipswich-corridor.geojson /tmp/full && Rscript check.R && Rscript server-test.R'
```

The branch CI uses a standard public Linux runner and publishes no image. The service is intended for a trusted local user. A shared online deployment would require a separate decision about hosting and resource limits.
