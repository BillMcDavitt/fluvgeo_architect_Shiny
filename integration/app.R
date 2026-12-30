library(shiny)
source("engine.R")
ui <- fluidPage(
 tags$head(tags$style(HTML("
 body{background:#f3f6f4;color:#143842;font:16px/1.55 system-ui}
 .container-fluid{max-width:1160px;padding:30px}
 h1{font:600 38px Georgia;margin:5px 0 12px}
 h3{font-size:19px;font-weight:600}small{color:#086558;font-weight:bold;letter-spacing:2px}
 .well,.panelBox{background:white;border:1px solid #d7e3de;padding:22px;border-radius:12px;box-shadow:none}
 .btn{color:white;background:#11645b;border:0;padding:10px 16px}
 .results{display:flex;gap:14px;flex-wrap:wrap;margin:15px 0}
 .measure{flex:1;background:#e7f4ee;padding:14px;border-radius:8px;min-width:130px}
 .measure b{display:block;font:600 25px system-ui}
 "))),
 tags$small("FLUVGEO ARCHITECT   /   INTEGRATION PREVIEW"),
 h1("Ipswich River terrain lab"),
 p("US 1 in Topsfield to County Street in Ipswich, Massachusetts. USGS 3DEP grid at ",surfaces$resolution[1]," m resolution."),
 sidebarLayout(sidebarPanel(
  h3("Choose a transect"),
  sliderInput("station","Distance downstream of US 1 (m)",100,19900,11500,step=100),
  sliderInput("rise","Height above center cell (m)",.1,2,.5,step=.1),
  actionButton("apply","Calculate both models"),
  hr(),p("Apply changes to update both results. Each transect spans 50 m on either side of the mapped centerline."),
  downloadButton("download","Section CSV"),br(),br(),downloadButton("metrics","Results CSV")),
 mainPanel(div(class="panelBox",
  textOutput("caption"),plotOutput("section",height=270),
  h3("fluvgeo \u00b7 sampled cross section"),uiOutput("fg"),
  textOutput("banks"),uiOutput("ratios"),p("The gold line is the flood-prone trial at twice the selected rise. Ratios are withheld if either endpoint is wet at the relevant level. This scenario does not identify field bankfull."),
  h3("River Architect \u00b7 local terrain"),uiOutput("ra"),plotOutput("pools",height=315),
  p("Blue cells connect to the center cell through shared edges. Gold marks isolated low ground. Gray is above the trial plane. White indicates missing terrain. Paths outside the window are unknown."),
  p("The 100 \u00d7 100 m north-up window uses triangles between DEM cell centers. Triangles touching missing terrain are excluded."),
  tags$strong("Exploratory terrain calculation"),
  p("Both calculations use a local horizontal plane. They include isolated depressions. The plane is independent of gage stage, and the volume is geometric capacity below the plane. No flood routing or surveyed bathymetry is included.")
 ))))
server <- function(input,output,session){
 result <- eventReactive(input$apply,{
  req(input$station,input$rise)
  s <- as.integer(input$station)
  stopifnot(s %in% surfaces$chainage,is.finite(input$rise),input$rise>=.1,input$rise<=2)
  p <- section_at(s)
  dims <- dimensions(p,input$rise)
  local <- surface_at(s,dims$elevation_m)
  list(s=s,p=p,d=dims,v=local$stats,grid=local$grid)
 },ignoreNULL=FALSE)
 box <- function(title,value,unit) div(class="measure",title,tags$b(if(is.na(value)) "Unresolved" else sprintf("%.2f %s",value,unit)))
 output$caption <- renderText({r<-result();sprintf("Section %d m  /  Plane elevation %.2f m",r$s,r$d$elevation_m)})
 output$section <- renderPlot({
  r<-result();p<-r$p;z<-r$d$elevation_m
  par(mar=c(4,4.5,1,1))
  plot(p$offset,p$elevation,type="n",ylim=range(c(p$elevation,z,r$d$flood_plane_m))+c(-.1,.1),
    xlab="Offset (m)",ylab="DEM elevation (m)",las=1,bty="l")
  grid(col="#e5ecea")
  x<-seq(-50,50,length.out=1001);y<-approx(p$offset,p$elevation,x)$y
  polygon(c(x,rev(x)),c(pmin(y,z),rep(z,length(x))),col="#91dadd",border=NA)
  abline(h=r$d$flood_plane_m,col="#be7511",lty=3,lwd=2)
  abline(h=z,col="#176e94",lty=2,lwd=2)
  lines(p$offset,p$elevation,col="#254f41",lwd=3)
 })
 output$fg <- renderUI({
  d<-result()$d
  div(class="results",box("Sampled width",d$width_m,"m"),box("Mean depth",d$mean_depth_m,"m"),box("Section area",d$area_m2,"m\u00b2"))
 })
 output$banks <- renderText({
  r<-result()
  if(any(r$p$elevation[c(1,nrow(r$p))]<=r$d$elevation_m))
   "Water reaches a section edge. Bank width is unresolved. fluvgeo counts wet samples times spacing, so sampled width can exceed the 100 m span."
  else "Sampled width counts all wet stations, including isolated lows."
 })
 output$ratios <- renderUI({
  d <- result()$d
  div(class="results",box("Sampled flood width",d$flood_width_m,"m"),
      box("Width / hydraulic depth",d$width_depth,""),box("Entrenchment",d$entrenchment,""))
 })
 output$pools <- renderPlot({
  a <- result()$grid
  xy <- seq(-50,50,length.out=nrow(a))
  par(mar=c(4,4,1,1))
  image(xy,xy,t(a[nrow(a):1,]),breaks=seq(-.5,3.5),asp=1,
    col=c("white","#dae0dd","#12799c","#edaa34"),xlab="East (m)",ylab="North (m)",las=1)
  points(0,0,pch=3,cex=1.3,lwd=2)
 })
 output$metrics <- downloadHandler(filename=function()paste0("Ipswich-results-",result()$s,"m.csv"),
  content=function(file){
   r<-result()
   write.csv(data.frame(chainage_m=r$s,resolution_m=surfaces$resolution[1],r$d,
     plan_area_m2=r$v[1],volume_m3=r$v[2],connected_cells=r$v[3],
     isolated_cells=r$v[4],isolated_regions=r$v[5]),file,row.names=FALSE)
  })
 output$ra <- renderUI({
  v<-result()$v
  div(class="results",box("Plan area below plane",v[1],"m\u00b2"),box("Volume below plane",v[2],"m\u00b3"),box("Isolated regions",v[5],""))
 })
 output$download <- downloadHandler(filename=function()paste0("Ipswich-",result()$s,"m.csv"),
  content=function(file){r<-result();write.csv(transform(r$p,plane_m=r$d$elevation_m),file,row.names=FALSE)})
}
shinyApp(ui,server)
