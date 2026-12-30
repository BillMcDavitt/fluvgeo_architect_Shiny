life_ui <- function() tagList(
 hr(),h3("Restoration feature lifespan and riparian recruitment"),
 p("Exploratory scenarios on connected land above the reference surface, excluding mapped river cells. Active grading adds a comparison and switches maps to graded terrain."),
 selectInput("localYear","Water levels",c(setNames(2025:2016,paste("Ipswich spring",2025:2016)),"Version 2.0 illustrative"=0)),
 conditionalPanel("input.localYear != '0'",
 p("USGS 01102000. Empirical annual peaks from 1931–2025 include regulation and estimated values. Rating 35 converts flows to stage. Uniform changes above the 2016–2025 median-flow stage (3.64 ft) are a proxy across reaches. No hydraulic routing or design flood analysis."),
 p("Silver maple scenario. Assumed seed release May 15–28, daily flow replay through June 27. Stress and inundation tolerances remain unverified locally. No substrate or scour survival model."),
 checkboxInput("fitPlants","Fit stress threshold from field plots",FALSE),
 conditionalPanel("input.fitPlants",fileInput("fieldPlots","CSV with year, height_m, alive",accept=".csv"),
 p("At least six connected plots with both outcomes. Use 2016–2025, metres above the mapped reference and 1 for established or 0 for absent. Fitting overrides stress. Flat fits are rejected."))),
 fluidRow(column(4,selectInput("featureType","Feature",c("Planting"="Generic","Side channel"="sidech","Grading"="grade"))),
 column(4,numericInput("energySlope","Energy slope (m/m)",.001,.00001,.1,.00001)),
 column(4,numericInput("grain84","D84 (mm)",12,.1,500))),
 conditionalPanel("input.localYear == '0'",p("Fixed rises of 0.5, 1, 1.5 and 2 m. Fremont cottonwood example with linear recession.")),
 p("Initial rise and days apply only to Version 2.0. Lethal decline is twice stress."),
 fluidRow(column(4,numericInput("springRise","Initial rise (m)",1,.1,5,.1)),
 column(4,numericInput("springDays","Days to zero",50,5,150,1)),
 column(4,numericInput("springStress","Stress (cm/day)",2.5,.1,20,.1))),
 actionButton("runLife","Screen restoration"),downloadButton("allLife","20 reaches at defaults"),
 textOutput("lifeNotice"),uiOutput("lifeResults")
)
life_eval <- function(i,feature,v,edit,year,field){
 tmp<-tempfile();dir.create(tmp);on.exit(unlink(tmp,recursive=TRUE))
 if(!is.null(edit))writeBin(edit$tif,file.path(tmp,"change.tif"))
 if(!is.null(field)){
   d<-read.csv(field)
   stopifnot(all(c("year","height_m","alive") %in% names(d)),nrow(d)<=10000)
   write.table(d[c("year","height_m","alive")],file.path(tmp,"field.csv"),sep=",",col.names=FALSE,row.names=FALSE)
 }
 status<-system2(Sys.getenv("PYTHON","python3"),c("life.py",shQuote(root),shQuote(tmp),
   as.integer(i),feature,sprintf("%.9f",v[1:3]),as.integer(v[4]),sprintf("%.9f",v[5]),year))
 stopifnot(status==0)
 tif<-file.path(tmp,"life.tif")
 maps<-lapply(1:2,function(k)
    as.matrix(read.table(file.path(tmp,paste0(k,".txt")))))
 list(rows=read.csv(file.path(tmp,"life.csv")),maps=maps,tif=readBin(tif,"raw",n=file.size(tif)))
}
life_server <- function(input,output,session,result,grading,box){
 ans<-reactiveVal(NULL);notice<-reactiveVal("")

 inputs<-reactive(list(input$featureType,input$energySlope,input$grain84,input$springRise,input$springDays,input$springStress))
 observeEvent(list(result()$s,grading(),input$apply,inputs(),input$localYear,input$fitPlants,input$fieldPlots),{ans(NULL);notice("")},priority=10)
 observeEvent(input$runLife,{
  ans(NULL)
  v<-unlist(inputs()[-1])
  if(!isTRUE(input$featureType %in% c("Generic","grade","sidech") && length(v)==5 &&
   is.numeric(v) && all(v>=c(.00001,.1,.1,5,.1) & v<=c(.1,500,5,150,20)) && v[4]==floor(v[4])))
    return(notice("Check limits and enter whole days."))
  notice("")
  year<-as.integer(input$localYear)
  if(!isTRUE(year %in% c(0,2016:2025)))return(notice("Select a year."))
  field<-NULL
  if(year>0 && isTRUE(input$fitPlants)){
   field<-input$fieldPlots$datapath
   if(is.null(field))return(notice("Choose a field CSV."))
  }
  tryCatch(ans(life_eval(result()$trial$summary$reach,input$featureType,v,grading(),year,field)),
    error=function(e)notice("Screening failed. Check inputs and field CSV. Fitting requires variation in modeled scores across thresholds."))
 })
 output$lifeNotice<-renderText(notice())
 output$lifeResults<-renderUI({
  x<-tail(req(ans())$rows,1)
  tagList(if(x$year>0)tagList(
   strong(sprintf("Reach %d / %s / spring %d / stress %.2f cm per day",x$reach,x$terrain,x$year,x$stress_cm_day)),
   p(if(x$field_n>0)sprintf("%d field plots, training mean squared error %.3f",x$field_n,x$fit_mse) else "No field fit. Using the scenario threshold."),
   tableOutput("localFlood")) else strong(sprintf("Reach %d / %s terrain / %.2f cm per day",x$reach,x$terrain,100*x$spring_m/x$days)),
   p("Areas in hectares by first threshold crossing (Y), no crossing through 25 years, and recruitment score."),
   div(style="overflow:auto",tableOutput("lifeTable")),
   radioButtons("lifeLayer","Map",c("First crossing","Recruitment"),inline=TRUE),
   plotOutput("lifePlot",height=320),textOutput("lifeKey"),
   downloadButton("lifeCSV","Scenario CSV"),downloadButton("lifeTif","Two-band GeoTIFF"))
 })
 output$localFlood<-renderTable({
   x<-req(ans())$rows[1,]
   get4<-function(prefix,unit)as.numeric(unlist(x[paste0(prefix,c(2,5,10,25),unit)]))
   data.frame(Years=c(2,5,10,25),Annual_percent=c(50,20,10,4),Flow_cfs=get4("q","_cfs"),
     Stage_ft=get4("gage","_ft"),Rise_m=get4("rise","_m"))
 },digits=3)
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
