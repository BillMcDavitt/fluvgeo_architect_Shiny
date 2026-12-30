# FluvGeo Architect

[Open the workbench](https://billmcdavitt.github.io/fluvgeo_architect_Shiny/)

Move the water elevation slider on the synthetic survey, select Cut & fill, then export results. The public app runs entirely in the browser. No installer or account is needed. GitHub Pages publishes index.html from main.

## Use a survey

Provide a plain CSV with station,elevation or station,elevation,proposed as the header. Use 2–10,000 numeric rows in increasing station order, under 2 MB. Select feet or metres for all columns and reach length. Use one vertical datum. Changing units only changes interpretation. Review the example CSV in the app.

## Methods and limits

* [fluvgeo](https://github.com/FluvialGeomorph/fluvgeo/blob/main/R/xs_geometry.R) (CC0) inspired the positive-depth integration. The app clips straight segments at the waterline, includes isolated depressions, and integrates trapezoids. Its wetted width and area-weighted mean depth differ from station sampling. Water level is a user scenario, not an automatic bankfull determination.
* [River Architect](https://github.com/RiverArchitect/riverarchitect/blob/HEAD/src/riverarchitect/volume_assessment.py) ([BSD terms](RiverArchitect-LICENSE.txt)) informed the proposed-minus-existing differences. The section is extruded over the entered length. This is a screening estimate, not the full triangulated DEM algorithm. Positive net means fill.
* These are browser adaptations. No upstream packages run on Pages. HydroGeoFetch and PyFlwDir are future integrations. Validate against independent surveys and reference software before design use.

## Development

Open index.html or run `node test.cjs` for numerical and input checks. The optional [R Shiny companion](app.R) compares integrated and station-sampled geometry in feet. Run `shiny::runApp(".")` with R and shiny on a separate host. Pages serves only the browser version.
