life_ui <- function() tagList(
 hr(),h3("Restoration feature lifespan and riparian recruitment"),
 p("Exploratory scenarios on connected land above the reference surface, excluding mapped river cells. Active grading adds a comparison and switches maps to graded terrain."),
 p("Assumed 2, 5, 10 and 25 year events raise water by 0.5, 1, 1.5 and 2 m. First shear threshold crossing indicates exposure, not service life or a local flood frequency estimate."),
 fluidRow(column(4,selectInput("featureType","Feature",c("Planting"="Generic","Side channel"="sidech","Grading"="grade"))),
 column(4,numericInput("energySlope","Energy slope (m/m)",.001,.00001,.1,.00001)),
 column(4,numericInput("grain84","D84 (mm)",12,.1,500))),
 p("Separate spring scenario using River Architect's Fremont cottonwood template as an example. Water falls uniformly to zero from May 2. Seed release ends June 20. Lethal decline is twice the stress setting. No local species calibration, bed preparation or scour survival."),
 fluidRow(column(4,numericInput("springRise","Initial rise (m)",1,.1,5,.1)),
 column(4,numericInput("springDays","Days to zero",50,5,150,1)),
 column(4,numericInput("springStress","Stress (cm/day)",2.5,.1,20,.1))),
 actionButton("runLife","Screen restoration"),downloadButton("allLife","20 reaches at defaults"),
 textOutput("lifeNotice"),uiOutput("lifeResults")
)
life_eval <- function(i,feature,v,edit){
 tmp<-tempfile();dir.create(tmp);on.exit(unlink(tmp,recursive=TRUE))
 if(!is.null(edit))writeBin(edit$tif,file.path(tmp,"change.tif"))
 status<-system2(Sys.getenv("PYTHON","python3"),c("life.py",shQuote(root),shQuote(tmp),
   as.integer(i),feature,sprintf("%.9f",v[1:3]),as.integer(v[4]),sprintf("%.9f",v[5])))
 stopifnot(status==0)
 tif<-file.path(tmp,"life.tif")
 maps<-lapply(1:2,function(k)
    as.matrix(read.table(file.path(tmp,paste0(k,".txt")))))
 list(rows=read.csv(file.path(tmp,"life.csv")),maps=maps,tif=readBin(tif,"raw",n=file.size(tif)))
}
life_server <- function(input,output,session,result,grading,box){
 ans<-reactiveVal(NULL);notice<-reactiveVal("")

 inputs<-reactive(list(input$featureType,input$energySlope,input$grain84,input$springRise,input$springDays,input$springStress))
 observeEvent(list(result()$s,grading(),input$apply,inputs()),{ans(NULL);notice("")},priority=10)
 observeEvent(input$runLife,{
  ans(NULL)
  v<-unlist(inputs()[-1])
  if(!isTRUE(input$featureType %in% c("Generic","grade","sidech") && length(v)==5 &&
   is.numeric(v) && all(v>=c(.00001,.1,.1,5,.1) & v<=c(.1,500,5,150,20)) && v[4]==floor(v[4])))
    return(notice("Check limits and enter whole days."))
  notice("")
  tryCatch(ans(life_eval(result()$trial$summary$reach,input$featureType,v,grading())),
    error=function(e)notice("Screening failed. Check reach data and scenario inputs."))
 })
 output$lifeNotice<-renderText(notice())
 output$lifeResults<-renderUI({
  x<-tail(req(ans())$rows,1)
  tagList(strong(sprintf("Reach %d / %s terrain / %.2f cm per day",x$reach,x$terrain,100*x$spring_m/x$days)),
   p("Areas in hectares by first threshold crossing (Y), no crossing through 25 years, and recruitment score."),
   div(style="overflow:auto",tableOutput("lifeTable")),
   radioButtons("lifeLayer","Map",c("First crossing","Recruitment"),inline=TRUE),
   plotOutput("lifePlot",height=320),textOutput("lifeKey"),
   downloadButton("lifeCSV","Scenario CSV"),downloadButton("lifeTif","Two-band GeoTIFF"))
 })
 output$lifeTable<-renderTable({
  x<-req(ans())$rows
  data.frame(Terrain=x$terrain,Y2=x$first_2y_ha,Y5=x$first_5y_ha,Y10=x$first_10y_ha,
    Y25=x$first_25y_ha,None=x$no_failure_ha,Favorable=x$favorable_ha,Partial=x$partial_ha)
 },digits=4)
 output$lifeKey<-renderText(if(req(input$lifeLayer)=="Recruitment")
   "Dark green is favorable and light green partial. Gray is unsuitable or outside the spring band."
   else "Red 2 years, orange 5, gold 10, blue 25, teal no crossing. Gray outside event footprint.")
 output$lifePlot<-renderPlot({
  k<-match(req(input$lifeLayer),c("First crossing","Recruitment"))
  a<-req(ans())$maps[[k]]
  colors<-if(k==1)c("white","#dedfd9","#bb3344","#e57233","#ebbc39","#438acd","#126761") else
    c("white","#dedfd9","#98cd77","#146347")
  imageGrid<-if(k==1)matrix(match(a,c(-1,0,2,5,10,25,26))-2,nrow(a)) else ifelse(a<0,-1,ceiling(2*a))
  par(mar=c(0,0,2,0))
  image(t(imageGrid[nrow(a):1,,drop=FALSE]),asp=nrow(a)/ncol(a),axes=FALSE,useRaster=TRUE,
    breaks=seq(-1.5,length(colors)-1.5),col=colors,main=paste(input$lifeLayer,"/ North up"))
 })
 output$allLife<-downloadHandler("life-screen.csv",function(file)file.copy(file.path(root,"life-screen.csv"),file))
 output$lifeCSV<-downloadHandler("life-results.csv",function(file)write.csv(req(ans())$rows,file,row.names=FALSE))
 output$lifeTif<-downloadHandler("life.tif",function(file)writeBin(req(ans())$tif,file))
 ans
}
