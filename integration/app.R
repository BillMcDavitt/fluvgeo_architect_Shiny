source("monitor.R")
library(shiny)
source("engine.R")
source("restoration.R")
source("fish.R")
source("life.R")
detailsBox <- function() tags$details(tags$summary("Compare all 20 reaches"),div(style="overflow:auto",tableOutput("comparison")))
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
 tags$small("FLUVGEO ARCHITECT   /   VERSION 2.1"),
 h1("Ipswich River terrain lab"),
 p("US 1 in Topsfield to County Street in Ipswich, Massachusetts. USGS 3DEP grid at ",surfaces$resolution[1]," m resolution."),
 sidebarLayout(sidebarPanel(
  h3("Choose a transect"),
  sliderInput("station","Distance downstream of US 1 (m)",100,19900,11500,step=100),
  sliderInput("rise","Trial bankfull rise for this reach (m)",.1,2,.5,step=.1),
  checkboxInput("adaptive","Extend transects to dry ground",TRUE),
  h3("Hydraulic scenario"),
  numericInput("flow","Discharge (m\u00b3/s)",10,min=.001,step=.1),
  numericInput("grain","D84 grain diameter (mm)",16,min=.001,step=1),
  numericInput("critical","Critical Shields number for D84",.045,min=.001,step=.005),
  p("Illustrative inputs. D84 is the grain size for which 84% of material is finer."),
  actionButton("apply","Apply to selected reach"),
  p("The station picks a reach. Applying updates that reach only. Other reaches retain their last trial in this session, initially 0.5 m with adaptive sections."),
  downloadButton("allBank","20 reaches CSV"),br(),br(),downloadButton("stationBank","Reach sections CSV"),
  hr(),p("Apply changes to update both results. Start at 50 m per side. Each side can extend to 500 m, stopping at dry ground, the terrain edge or another crossing of the mapped channel."),
  downloadButton("download","Section CSV"),br(),br(),downloadButton("metrics","Results CSV"),hr(),downloadButton("reachCSV","Reach CSV"),br(),br(),downloadButton("bendCSV","Bend CSV")),
 mainPanel(div(class="panelBox",
  h3("Reach bankfull scenario"),textOutput("reachTitle"),uiOutput("bankCards"),
  plotOutput("reachMap",height=310,brush=brushOpts("footprint",resetOnNew=TRUE)),
  p("Blue connects at the trial rise. Teal connects only at twice the rise. Amber marks isolated low ground that reconnects at the higher level. Purple remains isolated at the higher level. Gray is higher terrain."),
  textOutput("connections"),
  p("Area includes the channel. Paths follow shared cell edges inside each reach. The surface uses interpolated center-cell elevations. Neither level is a surveyed bankfull or flood prediction."),
  restore_ui(),fish_ui(),life_ui(),monitor_ui(),detailsBox(),
  hr(),h3("Channel profile and bends"),uiOutput("reachInfo"),
  plotOutput("long",height=215),plotOutput("plan",height=320),
  textOutput("bendInfo"),
  p("Slope uses DEM elevations along the channel. Bridges and water surfaces can bias it. Sinuosity divides channel length by endpoint distance. Bends are estimated from a smoothed centerline without surveyed banks."),
  hr(),textOutput("caption"),plotOutput("section",height=270),
  h3("fluvgeo \u00b7 sampled cross section"),uiOutput("fg"),
  textOutput("banks"),uiOutput("ratios"),p("The gold line is the flood-prone trial at twice the selected rise. Ratios are withheld if either endpoint is wet at the relevant level. This scenario does not identify field bankfull."),
  h3("Shear stress and stream power"),uiOutput("hydro"),
  p("Slope shear and power use the fitted reach slope as an energy slope proxy. Nonpositive slopes are excluded. Velocity shear uses River Architect resistance and flow divided by sampled area."),
  h3("Sediment mobility"),uiOutput("mobility"),
  p("Mobility ratio = velocity-based Shields number divided by your threshold. A ratio of 1 or more indicates potential motion of D84. This does not predict sediment transport rate."),
  p("Discharge and trial depth are independent assumptions. Geometry-dependent results require dry margins. The DEM may depict a water surface."),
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
  validate(need(all(is.finite(c(input$flow,input$grain,input$critical))) &&
    all(c(input$flow,input$grain,input$critical)>0) && length(c(input$flow,input$grain,input$critical))==3,
    "Enter positive flow, grain size and critical Shields values."))
  p <- section_at(s,input$rise,!identical(input$adaptive,FALSE))
  dims <- dimensions(p,input$rise)
  local <- surface_at(s,dims$elevation_m)
  h<-hydraulics(dims,reaches$slope_pct[findInterval(s,reaches$start_m)],input$flow,input$grain,input$critical)
  trial <- reach_trial(findInterval(s,reaches$start_m),input$rise,!identical(input$adaptive,FALSE))
  list(trial=trial,s=s,p=p,h=h,d=dims,v=local$stats,grid=local$grid)
 },ignoreNULL=FALSE)
 box <- function(title,value,unit) div(class="measure",title,tags$b(if(is.na(value)) "Unresolved" else sprintf(if(abs(value)<.1)"%.4g %s" else "%.2f %s",value,unit)))
 grading <- restore_server(input,output,session,result,box)
 surveyPair <- monitor_server(input,output,result)
 lifeResult <- life_server(input,output,session,result,grading,box)
 fishResult <- fish_server(input,output,session,result,grading,box)
 scenarios <- reactiveVal(read_layer("bankfull"))
 observeEvent(result(),{
  a <- result()$trial$summary
  allRows <- scenarios()
  allRows[a$reach,] <- a
  scenarios(allRows)
 })
 output$reachTitle <- renderText({
  a<-result()$trial$summary
  sprintf("Reach %02d  /  %.2f to %.2f km  /  +%.2f m trial, +%.2f m flood-prone. Dry margins at %d of %d sections, %d at the higher level.",
   a$reach,a$start_m/1000,a$end_m/1000,a$rise_m,2*a$rise_m,a$usable,a$sections,a$flood_usable)
 })
 output$bankCards <- renderUI({
  a<-result()$trial$summary
  tagList(div(class="results",box("Median width",a$median_width_m,"m"),
   box("Hydraulic depth (median)",a$median_hydraulic_depth_m,"m"),
   box("Median area",a$median_area_m2,"m\u00b2")),
   div(class="results",box("Flood width (median)",a$median_flood_width_m,"m"),
   box("Median entrenchment",a$median_entrenchment,""),box("Connected",a$connected_ha,"ha")))
 })
 output$reachMap <- renderPlot({
   a<-result()$trial$grid
   par(mar=c(0,0,2,0))
   image(t(a[nrow(a):1,,drop=FALSE]),asp=nrow(a)/ncol(a),axes=FALSE,
      useRaster=TRUE,breaks=seq(-.5,5.5),col=c("white","#dce4e1","#16538a","#27bcb4","#832e92","#f1a51d"),
      main="Reach connectivity  /  North up")
 })
 output$connections <- renderText({
   a<-result()$trial$summary
   sprintf("At trial level %.3f ha are isolated. At twice the rise %.3f ha connect, a gain of %.3f ha including %.3f ha of previously isolated ground.",
    a$isolated_ha,a$high_connected_ha,a$added_ha,a$reconnected_ha)
 })
 output$comparison <- renderTable({
  x<-scenarios()
  data.frame(Reach=x$reach,Rise_m=x$rise_m,Usable=x$usable,Width_m=x$median_width_m,
    Connected_ha=x$connected_ha,Isolated_ha=x$isolated_ha,Gain_ha=x$added_ha)
 },digits=3,na="--")
 output$allBank <- downloadHandler("Ipswich-bankfull.csv",function(file)write.csv(scenarios(),file,row.names=FALSE))
 output$stationBank <- downloadHandler("Ipswich-reach-sections.csv",function(file){
  a<-result()$trial
  write.csv(data.frame(reach=a$summary$reach,rise_m=a$summary$rise_m,a$details),file,row.names=FALSE)
 })
 reach <- reactive(reaches[findInterval(result()$s,reaches$start_m),])
 bend <- reactive(bends[which.min(abs(bends$apex_m-result()$s)),])
 output$reachInfo <- renderUI({
  a<-reach()
  tagList(strong(sprintf("Reach %.2f to %.2f km",a$start_m/1000,a$end_m/1000)),
  div(class="results",box("Downstream slope",a$slope_pct,"%"),box("Reach sinuosity",a$sinuosity,""),box("Full corridor sinuosity",overall$sinuosity,"")))
 })
 output$long <- renderPlot({
  par(mar=c(4,4,1,1))
  plot(profile$station/1000,profile$elevation,type="l",col="#006659",xlab="Distance from US 1 (km)",ylab="Elevation (m)",las=1)
  abline(v=c(reach()$start_m,reach()$end_m)/1000,lty=3)
  abline(v=result()$s/1000,col="#bc5715",lwd=2)
 })
 output$plan <- renderPlot({
  b<-bend();s<-result()$s
  q<-subset(profile,station>=min(s,b$start_m)-100 & station<=max(s,b$end_m)+100)
  par(mar=c(2,1,2,1))
  plot(q$east,q$north,asp=1,type="l",lwd=3,col="#146b78",axes=FALSE,xlab="",ylab="",main="Nearest bend  /  North up")
  k<-match(c(b$start_m,b$apex_m,b$end_m),q$station)
  lines(q$east[k[c(1,3)]],q$north[k[c(1,3)]],lty=2,col="#765894",lwd=2)
  points(q$east[k],q$north[k],pch=21,bg="#f2b551",cex=1.4)
  points(q$east[q$station==s],q$north[q$station==s],pch=3,cex=2,lwd=2)
  mtext("Cross = section center    /    Gold = bend apices    /    Dashed = wavelength",1,line=.35,cex=.76)
 })
 output$bendInfo <- renderText({
  b<-bend()
  sprintf("Apex at %.2f km, turning %s downstream. Wavelength %.0f m, apex offset %.0f m, local radius %.0f m.",b$apex_m/1000,if(b$turn>0)"left" else "right",b$wavelength_m,b$apex_offset_m,b$radius_m)
 })
 output$reachCSV <- downloadHandler("Ipswich-reaches.csv",function(file)write.csv(reaches,file,row.names=FALSE))
 output$bendCSV <- downloadHandler("Ipswich-bends.csv",function(file)write.csv(bends,file,row.names=FALSE))
 output$caption <- renderText({r<-result();sprintf("Section %d m  /  Span %.0f m  /  Plane %.2f m",r$s,r$d$span_m,r$d$elevation_m)})
 output$section <- renderPlot({
  r<-result();p<-r$p;z<-r$d$elevation_m
  par(mar=c(4,4.5,1,1))
  plot(p$offset,p$elevation,type="n",ylim=range(c(p$elevation,z,r$d$flood_plane_m))+c(-.1,.1),
    xlab="Offset (m)",ylab="DEM elevation (m)",las=1,bty="l")
  grid(col="#e5ecea")
  x<-seq(min(p$offset),max(p$offset),length.out=2001);y<-approx(p$offset,p$elevation,x)$y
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
  if(!r$d$bounded)
   "Insufficient dry ground at a trial edge. Width is unresolved. Sampled width can exceed section span."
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
   write.csv(data.frame(chainage_m=r$s,resolution_m=surfaces$resolution[1],r$d,r$h,
     plan_area_m2=r$v[1],volume_m3=r$v[2],connected_cells=r$v[3],
     isolated_cells=r$v[4],isolated_regions=r$v[5]),file,row.names=FALSE)
  })
 output$hydro <- renderUI({
  h<-result()$h
  tagList(sprintf("Applied flow %g m\u00b3/s  /  Reach slope %.5f%%",h$flow_m3s,h$slope_pct),
   div(class="results",box("Hydraulic depth",h$hydraulic_depth_m,"m"),box("Mean velocity",h$velocity_ms,"m/s")),
   div(class="results",box("Slope shear",h$slope_shear_pa,"Pa"),box("Velocity shear",h$velocity_shear_pa,"Pa")),
   div(class="results",box("Stream power",h$power_W_per_m,"W/m"),box("Unit power",h$unit_power_W_per_m2,"W/m\u00b2")))
 })
 output$mobility <- renderUI({
  h<-result()$h
  tagList(sprintf("D84 %g mm  /  Critical Shields %g",h$D84_mm,h$critical_shields),
   if(is.na(h$threshold_met)) p("Unresolved section. Try extending the transect.") else
   div(class="measure",sprintf("Shields %.4g  /  Mobility ratio %.4g",h$shields84,h$mobility_ratio),
     tags$b(if(h$threshold_met)"At or above threshold" else "Below threshold")))
 })
 output$ra <- renderUI({
  v<-result()$v
  div(class="results",box("Plan area below plane",v[1],"m\u00b2"),box("Volume below plane",v[2],"m\u00b3"),box("Isolated regions",v[5],""))
 })
 output$download <- downloadHandler(filename=function()paste0("Ipswich-",result()$s,"m.csv"),
  content=function(file){r<-result();write.csv(transform(r$p,plane_m=r$d$elevation_m),file,row.names=FALSE)})
}
shinyApp(ui,server)
