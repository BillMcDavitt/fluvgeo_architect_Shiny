paths <- read.csv("paths.csv")
network <- function(ha){
 stopifnot(length(ha)==1,is.finite(ha),ha>=.1)
 d<-paths[paths$cells>=round(ha*100,6),]
 transform(d,area_ha=cells/100,length_m=sqrt((x-to_x)^2+(y-to_y)^2))
}
draw_network <- function(d){
 plot(paths$x,paths$y,asp=1,col="#cbd4d4",pch=16,cex=.25,xlab="Easting (m)",ylab="Northing (m)",main="Ipswich corridor / UTM 19N")
 if(nrow(d))segments(d$x,d$y,d$to_x,d$to_y,col=ifelse(d$edge==1,"#bd5421","#005788"),lwd=2)
 legend("topleft",c("Interior","Edge influence"),col=c("#005788","#bd5421"),lwd=2,bty="n",cex=.78)
}
compare_xs <- function(a,b,s){
 clean<-function(d){
  stopifnot(all(c("chainage","offset","elevation") %in% names(d)))
  d<-d[,c("chainage","offset","elevation")]
  stopifnot(all(vapply(d,is.numeric,logical(1))),all(is.finite(as.matrix(d))))
  d<-d[d$chainage==s,]
  stopifnot(nrow(d)>=2,!anyDuplicated(d$offset))
  d[order(d$offset),]
 }
 a<-clean(a)
 b<-clean(b)
 lo<-max(min(a$offset),min(b$offset))
 hi<-min(max(a$offset),max(b$offset))
 stopifnot(hi>lo)
 x<-sort(unique(c(a$offset,b$offset)))
 x<-x[x>=lo & x<=hi]
 at<-function(p,x)approx(p$offset,p$elevation,x)$y
 dz<-at(b,x)-at(a,x)
 k<-which(head(dz,-1)*tail(dz,-1)<0)
 x<-sort(unique(c(x,x[k]-dz[k]*diff(x)[k]/diff(dz)[k])))
 z<-at(a,x)
 w<-at(b,x)
 integrate_area<-function(y)sum(diff(x)*(head(y,-1)+tail(y,-1))/2)
 list(profile=data.frame(chainage=s,offset=x,earlier_m=z,later_m=w,change_m=w-z),
      summary=data.frame(span_m=hi-lo,loss_m2=integrate_area(pmax(z-w,0)),
        gain_m2=integrate_area(pmax(w-z,0)),net_m2=integrate_area(w-z)))
}
draw_pair<-function(p){
 plot(p$offset,p$earlier_m,type="l",col="#175382",lwd=2,ylim=range(p$earlier_m,p$later_m),
      xlab="Offset (m)",ylab="Elevation (m)",main=paste("Section",p$chainage[1],"m"))
 lines(p$offset,p$later_m,col="#bd5421",lwd=2,lty=2)
 legend("topright",c("Earlier","Later"),col=c("#175382","#bd5421"),lty=1:2,lwd=2,bty="n")
}
monitor_ui<-function()tagList(
 hr(),h3("Drainage paths"),
 p("10 m DEM across the corridor. Steepest downhill neighbor (D8). Flat cells and pits stop flow. Gray shows paths above 0.1 ha. Orange means an upstream cell touches the DEM boundary. Clipping limits contributing areas. These paths cannot delineate full watersheds."),
 numericInput("minHa","Minimum contributing area (ha)",1,min=.1,step=.1),
 textOutput("pathSummary"),plotOutput("pathPlot",height=390),
 downloadButton("pathCSV","Drainage links CSV"),
 hr(),h3("Repeat surveys and reporting"),
 p("Apply a station above. Use the section CSV as a template. Supply a later survey and optionally an earlier survey. Without an earlier file the applied terrain section is the baseline."),
 p("Use chainage, offset and elevation in metres with identical datum, origin and direction. Include the selected station and unique offsets. Linear interpolation spans gaps within the overlap. Positive change indicates elevation gain. DEMs may represent water surfaces."),
 fileInput("beforeXS","Earlier CSV (optional)",accept=".csv"),fileInput("afterXS","Later CSV",accept=".csv"),
 uiOutput("pairUI"),downloadButton("reportPDF","Download analysis PDF"))
report_pdf<-function(file,r,d,pair,label){
 pdf(file,width=8,height=10)
 on.exit(dev.off())
 par(mfrow=c(2,1),mar=c(4,4,3,1))
 plot(r$p$offset,r$p$elevation,type="l",lwd=2,col="#175382",main=paste("Ipswich River  /  station",r$s,"m"),
      xlab="Offset (m)",ylab="Elevation (m)",ylim=range(r$p$elevation,r$d$elevation_m))
 abline(h=r$d$elevation_m,col="#bd5421",lty=2)
 plot.new()
 a<-r$trial$summary
 h<-r$h
 notes<-c(paste("FluvGeo Architect  /  Version 2.1  /",Sys.Date()),
  sprintf("Reach %d    Trial rise %.2f m (dashed)    Usable sections %d of %d",a$reach,a$rise_m,a$usable,a$sections),
  sprintf("Median bounded width %.2f m    Median area %.2f m2",a$median_width_m,a$median_area_m2),
  sprintf("Discharge %.2f m3/s    Slope %.4f %%    D84 %.2f mm",h$flow_m3s,h$slope_pct,h$D84_mm),
  sprintf("Slope shear %.2f Pa    Stream power %.2f W/m",h$slope_shear_pa,h$power_W_per_m),
  sprintf("Corridor D8 threshold %.2f ha    %d links    %.2f km",label,nrow(d),sum(d$length_m)/1000),
  "USGS 3DEP terrain may reflect water levels. NA indicates unavailable metrics.",
  "Screening only. The clipped DEM excludes upstream drainage outside its boundary.",
  if(is.null(pair))"No repeat survey included." else pair$source)
 text(0,seq(.94,.14,length.out=length(notes)),notes,adj=0,cex=.91)
 par(mfrow=c(1,1))
 draw_network(d)
 if(!is.null(pair)){
  draw_pair(pair$profile)
  mtext(sprintf("Overlap %.2f m    Loss %.3f m2    Gain %.3f m2    Net %.3f m2",pair$summary$span_m,pair$summary$loss_m2,pair$summary$gain_m2,pair$summary$net_m2),side=3,cex=.8)
  mtext("Linear interpolation across shared offsets. Verify datum and survey alignment.",side=1,line=3,cex=.75)
 }
}
monitor_server<-function(input,output,result){
 links<-reactive({validate(need(isTRUE(is.finite(input$minHa)&&input$minHa>=.1),"Enter at least 0.1 ha."));network(input$minHa)})
 output$pathPlot<-renderPlot(draw_network(links()))
 output$pathSummary<-renderText({d<-links();sprintf("%d links / %.2f km / %d edge-influenced links. EPSG 26919.",nrow(d),sum(d$length_m)/1000,sum(d$edge))})
 output$pathCSV<-downloadHandler("Ipswich-D8.csv",function(file)write.csv(links(),file,row.names=FALSE))
 pair<-reactive({
  if(is.null(input$afterXS))return(NULL)
  r<-result()
  tryCatch({
   useDEM<-is.null(input$beforeXS)
   a<-if(useDEM)r$p else read.csv(input$beforeXS$datapath)
   p<-compare_xs(a,read.csv(input$afterXS$datapath),r$s)
   p$source<-if(useDEM)"Terrain baseline versus uploaded survey." else "Two uploaded surveys."
   p
  },error=function(e)validate(need(FALSE,paste("Check CSV columns, finite values, unique offsets and overlap at station",r$s))))
 })
 output$pairUI<-renderUI({p<-req(pair());tagList(p$source,plotOutput("repeatPlot"),tableOutput("difference"),downloadButton("difCSV","Change CSV"))})
 output$repeatPlot<-renderPlot(draw_pair(req(pair())$profile))
 output$difference<-renderTable(req(pair())$summary,digits=3)
 output$difCSV<-downloadHandler("Ipswich-changes.csv",function(file)write.csv(req(pair())$profile,file,row.names=FALSE))
 output$reportPDF<-downloadHandler("Ipswich-report.pdf",function(file)report_pdf(file,result(),links(),pair(),input$minHa))
 pair
}
