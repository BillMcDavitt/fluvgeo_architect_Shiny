# Ipswich River | US 1 to County Street

Select **US 1 to County Street** in Study area, accept replacement of the current boundary, then select **Get terrain**. The browser uses a prepared 10 m grid for the whole reach. The default 100 m spacing gives 200 cross sections over the 19.98 km reach. The preset is fixed. Select **Ipswich example** to return to the original editable gage reach. This is a Version 1.4 data addition.

## Endpoints and geometry

The centerline follows the [Esri USA Detailed Streams layer](https://services.arcgis.com/P3ePLMYs2RVChkJx/arcgis/rest/services/USA_Detailed_Streams/FeatureServer/0) in downstream order. The endpoints are intersections with [MassDOT Roads](https://www.arcgis.com/home/item.html?id=b06138b158694703a97d038be9a89610), not surveyed bridge positions.

| Crossing | Latitude | Longitude | Road object ID |
|---|---:|---:|---:|
| US 1, Boston Street, Topsfield | 42.625263 | −70.947792 | 367800 |
| County Street, Ipswich | 42.678907 | −70.835221 | 253320 |

Projected operations used NAD83 / UTM zone 19N (EPSG 26919). The flat-ended 60.96 m buffer each side covers 234.42 ha (579.28 acres). The baseline includes the channel. A generalized flowline can miss local bends. Width is measured from that line.

## Sanctuary coverage

The [MassGIS open space layer](https://www.arcgis.com/home/item.html?id=1d0b7b69d7e74eae8ee1de75af2d99af) yielded 22 features named Ipswich River Wildlife Sanctuary. The centerline intersects the dissolved parcels for about 6.17 km. The [MassDEP wetlands layer](https://www.arcgis.com/home/item.html?id=690300fa87ac4114a3d7d6f1ec95334f) includes marsh, swamp and open water. About 60.80 of 555.18 ha of those features inside the sanctuary lie in the baseline. The median DEM elevation of the excluded mapped wetlands and water is approximately 10.11 m. Samples along the centerline from km 2 to km 8 decrease from about 9.9 to 9.3 m. Terrain may represent water or bridge surfaces.

The expanded mask combines the baseline with a 500 m buffer each side along centerline segments intersecting the sanctuary, plus the sanctuary parcels and a 120 m margin. Interior gaps were filled for a continuous simple polygon. The 1,422.61 ha (3,515.34 acre) mask includes upland context and all mapped wetland and water area inside these parcels. These are coverage choices. Neither the parcel boundary nor the wetland inventory defines a hydraulic flood limit. The corridor may still truncate floods elsewhere.

## Terrain

USGS 3DEP MA CentralEastern 2021 B21, tiles [x34y473](https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/1m/Projects/MA_CentralEastern_2021_B21/TIFF/USGS_1M_19_x34y473_MA_CentralEastern_2021_B21.tif) and [x34y472](https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/1m/Projects/MA_CentralEastern_2021_B21/TIFF/USGS_1M_19_x34y472_MA_CentralEastern_2021_B21.tif). Native windows were mosaicked then masked by cell center. The two delivered 1 m grids share a 9,400 × 7,900 grid with −9999 outside each mask and no interior gaps. The browser overview averages valid elevations within each 10 m block, including partial edge blocks. Elevations are in metres. The [browser boundary and centerline](ipswich-corridor.geojson) and [10 m terrain](ipswich-corridor.tif) are bundled with the website.

Use the overview to inspect the long profile. A single fitted slope and one gage offset are unsuitable for hydraulic interpretation across this entire reach. Use shorter reaches and check local channel positions, controls, elevations and datum before quantitative analysis.
