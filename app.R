# Optional R Shiny companion. The public Pages site runs independently.
library(shiny)
sample_data <- read.csv(text = "station,elevation,proposed\n0,108,108\n6,106,106\n12,105.7,105\n16,105,103\n20,102,102\n24,100.6,101\n28,100,101\n32,100.4,101\n38,102,102\n42,105,104\n48,105.5,105.5\n55,107,107")
ui <- fluidPage(
  titlePanel("FluvGeo Architect | Survey comparison"),
  h4("Massachusetts regional bankfull estimates"),
  numericInput("basin", "Upstream drainage area (square miles)", 125, min=0.6, max=329),
  tableOutput("regional"),
  fileInput("area", "Optional study boundary GeoJSON for HydroGeoFetch", accept = c(".geojson",".json")),
  tableOutput("stations"),
  fileInput("csv", "Survey CSV in feet (optional)", accept = ".csv"),
  uiOutput("level"), plotOutput("section"),
  h4("Comparison with fluvgeo station sampling"),
  tableOutput("results"),
  p("Sample width assumes uniform spacing. The integrated result clips each segment at the waterline.")
)
server <- function(input, output, session) {
  output$regional <- renderTable({
    validate(need(requireNamespace("RegionalCurve", quietly=TRUE), "The Shiny host needs RegionalCurve."),
             need(isTRUE(input$basin>=0.6 && input$basin<=329), "Outside the Massachusetts area range."))
    dims <- c("width","depth","area","discharge")
    data.frame(Dimension=dims, Unit=c("ft","ft","ft²","ft³/s"),
      Estimate=RegionalCurve::RHG(region=rep("MA",4), drainageArea=rep(input$basin,4), dimensionType=dims))
  })
  output$stations <- renderTable({
    req(input$area)
    validate(need(requireNamespace("hydrogeofetch", quietly=TRUE) && requireNamespace("sf", quietly=TRUE),
                  "Station lookup requires hydrogeofetch and sf on the Shiny host."))
    features <- sf::st_read(input$area$datapath, quiet=TRUE)
    area <- features[sf::st_geometry_type(features) == "POLYGON", ]
    validate(need(nrow(area)==1, "Choose one exported study polygon."))
    gages <- hydrogeofetch::get_nwis(AOI=area, t_srs=4326)
    sf::st_drop_geometry(sf::st_filter(gages, sf::st_transform(area,4326)))
  })
  survey <- reactive({
    d <- if (is.null(input$csv)) sample_data else read.csv(input$csv$datapath)
    validate(need(all(c("station","elevation") %in% names(d)) &&
      nrow(d) >= 2 && is.numeric(d$station) && is.numeric(d$elevation) &&
      all(is.finite(c(d$station,d$elevation))) && all(diff(d$station)>0),
      "Use numeric station and elevation columns with strictly increasing stations."))
    d
  })
  output$level <- renderUI({
    z <- survey()$elevation
    sliderInput("h","Water elevation (ft)",min(z),max(z)+1,mean(z),step=0.01)
  })
  output$section <- renderPlot({
    d <- survey()
    req(input$h)
    plot(d$station,d$elevation,type="o",xlab="Station (ft)",ylab="Elevation (ft)",
         ylim=range(d$elevation,input$h),col="#895630")
    abline(h=input$h,col="#146991",lwd=2)
  })
  output$results <- renderTable({
    d <- survey()
    req(input$h)
    dx <- diff(d$station)
    depth <- input$h - d$elevation
    a <- head(depth,-1)
    b <- tail(depth,-1)
    span <- dx * (pmax(a,b)>0)
    cross <- a*b<0
    span[cross] <- dx[cross]*pmax(a,b)[cross]/abs(a-b)[cross]
    area <- sum(span*(pmax(0,a)+pmax(0,b))/2)
    # Adapted from FluvialGeomorph/fluvgeo R/xs_geometry.R (CC0)
    wet <- depth[depth>0]
    data.frame(Method=c("Integrated","Station sampling"),
      Width_ft=c(sum(span),mean(dx)*length(wet)),
      Mean_depth_ft=c(if(sum(span)>0) area/sum(span) else 0,
                      if(length(wet)) mean(wet) else 0))
  })
}
shinyApp(ui, server)