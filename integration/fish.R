fish_ui <- function() tagList(
 hr(),h3("Habitat suitability and fish stranding screen"),
 p("Rainbow / Steelhead Trout curves from River Architect are examples. Depth is height above the DEM, which can include the water surface. No local fish counts or calibrated habitat curves are used."),
 fluidRow(column(4,selectInput("life","Life stage",c("fry","juvenile","adult"),"juvenile")),
  column(4,numericInput("fall","Upper rise (m)",1,.05,5,.05)),
  column(4,numericInput("baseFish","Lower rise (m)",.5,0,5,.05))),
 fluidRow(column(4,numericInput("passage","Passage depth (m)",.1,.01,2,.01)),
  column(4,checkboxInput("useSpeed","Add uniform velocity",FALSE)),
  column(4,conditionalPanel("input.useSpeed",numericInput("fishSpeed","Speed (m/s)",.25,0,5,.05)))),
 p("These two rises are independent of the bankfull setting. Compare terrain first to include a graded alternative. Maps show the last terrain in the table."),
 actionButton("fishRun","Analyze recession"),downloadButton("fishAll","20 default reaches CSV"),
 textOutput("fishNotice"),uiOutput("fishResults"),
 p("Isolation flags potential exposure, not fish abundance, mortality or a probability. No movement timing, flow direction, culverts or routes outside the reach are modeled."))
fish_eval <- function(i,hi,lo,m,stage,speed,edit){
 tmp<-tempfile();dir.create(tmp);on.exit(unlink(tmp,recursive=TRUE))
 if(!is.null(edit))writeBin(edit$tif,file.path(tmp,"change.tif"))
 stopifnot(stage %in% c("fry","juvenile","adult"))
 status<-system2(Sys.getenv("PYTHON","python3"),c("fish.py",shQuote(root),shQuote(tmp),
   as.integer(i),sprintf("%.6f",c(hi,lo,m)),stage,sprintf("%.6f",speed)))
 stopifnot(status==0)
 tif<-file.path(tmp,"fish.tif")
 maps<-lapply(c("upper","lower","risk"),function(k)
    as.matrix(read.table(file.path(tmp,paste0(k,".txt")))))
 list(rows=read.csv(file.path(tmp,"fish.csv")),maps=maps,tif=readBin(tif,"raw",n=file.size(tif)))
}
fish_server <- function(input,output,session,result,grading,box){
 ans<-reactiveVal(NULL);notice<-reactiveVal("")
 observeEvent(list(result()$s,grading(),input$apply,input$life,input$fall,input$baseFish,
   input$passage,input$useSpeed,input$fishSpeed),{ans(NULL);notice("")},priority=10)
 observeEvent(input$fishRun,{
  ans(NULL)
  hi<-input$fall;lo<-input$baseFish;m<-input$passage
  speed<-if(isTRUE(input$useSpeed))input$fishSpeed else -1
  if(!isTRUE(hi>lo && hi<=5 && lo>=0 && m>=.01 && m<=2 && speed<=5 &&
    (!isTRUE(input$useSpeed)||speed>=0)))return(notice("Check the input limits. Upper rise must exceed lower rise."))
  notice("")
  tryCatch(ans(fish_eval(result()$trial$summary$reach,hi,lo,m,input$life,speed,grading())),
    error=function(e)notice("Analysis unavailable. Check that both rises provide a passable centerline and retry."))
 })
 output$fishNotice<-renderText(notice())
 output$fishResults<-renderUI({
  x<-tail(req(ans())$rows,1)
  tagList(strong(sprintf("Reach %d / %s terrain / %s",x$reach,x$terrain,x$stage)),
    div(class="results",box("Upper weighted",x$upper_weighted_ha,"ha"),
    box("Lower weighted",x$lower_weighted_ha,"ha"),box("Newly isolated",x$isolated_ha,"ha")),
    div(style="overflow:auto",tableOutput("fishTable")),
    p("Areas in hectares. Weighted area sums accessible cell area times suitability. Pools counts separate newly isolated patches."),
    radioButtons("fishLayer","Map",c("Upper suitability","Lower suitability","Stranding screen"),selected="Stranding screen",inline=TRUE),
    plotOutput("fishPlot",height=325),textOutput("fishKey"),
    downloadButton("fishCSV","Fish results CSV"),downloadButton("fishTif","Three-band GeoTIFF"))
 })
 output$fishTable<-renderTable({
  x<-req(ans())$rows
  data.frame(Terrain=x$terrain,UpperHSI_ha=x$upper_weighted_ha,LowerHSI_ha=x$lower_weighted_ha,
    Isolated=x$isolated_ha,Pools=x$isolated_pools,Shallow=x$shallow_ha,Dry=x$dry_ha)
 },digits=4)
 output$fishKey<-renderText(if(req(input$fishLayer)=="Stranding screen")
   "Blue remains accessible. Red is newly isolated but deep enough. Gold is shallow. Brown dries out. Gray was inaccessible at the upper rise."
   else "Suitability index from 0 to 1. Gray is zero or inaccessible. Pale green to dark teal increases in steps of 0.2.")
 output$fishPlot<-renderPlot({
  k<-match(req(input$fishLayer),c("Upper suitability","Lower suitability","Stranding screen"))
  a<-req(ans())$maps[[k]]
  colors<-if(k==3)c("white","#dedfd9","#206a9e","#db3544","#f4ba45","#90573c") else
    c("white","#dedfd9","#dcf4c8","#a4deba","#52baab","#198379","#014f50")
  imageGrid<-if(k==3)a else ifelse(a<0,-1,ceiling(5*a))
  par(mar=c(0,0,2,0))
  image(t(imageGrid[nrow(a):1,,drop=FALSE]),asp=nrow(a)/ncol(a),axes=FALSE,useRaster=TRUE,
    breaks=seq(-1.5,length(colors)-1.5),col=colors,main=paste(input$fishLayer,"/ North up"))
 })
 output$fishAll<-downloadHandler("fish-screen.csv",function(file)file.copy(file.path(root,"fish-screen.csv"),file))
 output$fishCSV<-downloadHandler("fish-results.csv",function(file)write.csv(req(ans())$rows,file,row.names=FALSE))
 output$fishTif<-downloadHandler("fish.tif",function(file)writeBin(req(ans())$tif,file))
 ans
}
