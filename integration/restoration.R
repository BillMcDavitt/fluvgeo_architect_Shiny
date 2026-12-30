screen <- read_layer("screening")
screen$usable_sections <- read_layer("bankfull")$usable
screen$station_m <- (screen$reach-1)*1000+500
screen <- screen[order(-screen$reconnected_ha,screen$cut_m3),]
restore_ui <- function() tagList(
 hr(),h3("Floodplain restoration screening"),
 p("Default trials for all reaches use a 0.5 m rise, a nominal 20 m opening and up to 0.5 m of cut. Ranked by previously isolated area reconnected. Check the number of usable sections before interpreting a gain."),
 tags$details(tags$summary("Compare all 20 default trials"),tableOutput("ranking")),
 downloadButton("screenCSV","Screening CSV"),
 p("Use the station slider and Apply to select a reach. Automatic mode tests a short straight cut to the largest eligible isolated patch. For manual grading, drag a rectangle on the reach map above and assign it below. Fill is optional. Use separate areas."),
 radioButtons("gradeMode","Cut location",c("Automatic opening"="auto","Drawn rectangle"="manual","No cut"="none"),inline=TRUE),
 fluidRow(column(4,numericInput("lower","Cut depth or limit (m)",.5,0,3,.1)),
          column(4,numericInput("opening","Automatic width (m)",20,20,100,5)),
          column(4,numericInput("raise","Fill depth (m)",.25,0,3,.05))),
 actionButton("markCut","Assign cut"),actionButton("markFill","Assign fill"),actionButton("resetEdit","Clear edits"),
 textOutput("editStatus"),actionButton("evaluate","Compare terrain"),
 uiOutput("gradeDetails"))
restore_trial <- function(a,mode,depth,width,fill,cut,place){
 params<-c(a$reach,a$rise_m,if(mode=="none")0 else depth,width,if(is.null(place))0 else fill,as.numeric(mode=="auto"),
           if(mode=="manual")cut else rep(-1,4),if(is.null(place))rep(-1,4) else place)
 stopifnot(length(params)==14,all(is.finite(params)),depth>=0,depth<=3,width>=20,width<=100,fill>=0,fill<=3)
 tmp<-tempfile()
 dir.create(tmp)
 on.exit(unlink(tmp,recursive=TRUE))
 status<-system2(Sys.getenv("PYTHON","python3"),c("restoration.py",shQuote(root),shQuote(tmp),sprintf("%.9f",params)))
 validate(need(status==0,"Check that the edits do not overlap and try again."))
 list(row=read.csv(file.path(tmp,"results.csv")),map=as.matrix(read.table(file.path(tmp,"map.txt"))),
      tif=readBin(file.path(tmp,"change.tif"),"raw",n=file.size(file.path(tmp,"change.tif"))))
}
restore_server <- function(input,output,session,result,box){
 cut<-reactiveVal(NULL);place<-reactiveVal(NULL);answer<-reactiveVal(NULL)
 clear<-function(){cut(NULL);place(NULL);answer(NULL);session$resetBrush("footprint")}
 observeEvent(result(),clear())
 observeEvent(input$resetEdit,clear())
 capture<-function(){
  b<-req(input$footprint)
  p<-pmax(0,pmin(1,c(b$xmin,b$xmax,b$ymin,b$ymax)))
  req(length(p)==4,p[2]>p[1],p[4]>p[3])
  answer(NULL)
  session$resetBrush("footprint")
  p
 }
 observeEvent(input$markCut,{cut(capture());updateRadioButtons(session,"gradeMode",selected="manual")})
 observeEvent(input$markFill,{place(capture())})
 observeEvent(list(input$lower,input$raise,input$opening,input$gradeMode),answer(NULL))
 output$editStatus<-renderText(sprintf("Applied reach %d. Cut rectangle %s. Fill rectangle %s.",result()$trial$summary$reach,if(is.null(cut()))"unset" else "saved",if(is.null(place()))"unset" else "saved"))
 output$ranking<-renderTable(screen[,c("reach","station_m","usable_sections","cut_m3","reconnected_ha","net_ha")],digits=3)
 output$screenCSV<-downloadHandler("Ipswich-screening.csv",function(file)write.csv(screen,file,row.names=FALSE))
 observeEvent(input$evaluate,{
   answer(NULL)
   if(input$gradeMode=="manual" && is.null(cut()))return(showNotification("Assign a cut rectangle first.",type="warning"))
   if(input$gradeMode=="none" && is.null(place()))return(showNotification("Assign a fill rectangle first.",type="warning"))
   if(!isTRUE(input$lower>=0 && input$lower<=3 && input$raise>=0 && input$raise<=3 && input$opening>=20 && input$opening<=100))
     return(showNotification("Use 0 to 3 m depths and 20 to 100 m width.",type="warning"))
   tryCatch(answer(restore_trial(result()$trial$summary,input$gradeMode,input$lower,input$opening,input$raise,cut(),place())),
     error=function(e)showNotification("Could not compare terrain. Check for overlapping edits.",type="error"))
 })
 output$gradeDetails<-renderUI({
  x<-req(answer())$row
  tagList(if(!x$cut_cells && !x$fill_cells) p("No eligible terrain changed. Try a different location or manual grading."),
   div(class="results",box("Cut",x$cut_m3,"m\u00b3"),box("Fill",x$fill_m3,"m\u00b3"),box("Fill minus cut",x$net_fill_m3,"m\u00b3")),
   div(class="results",box("Before",x$before_ha,"ha"),box("After",x$after_ha,"ha"),box("Reconnected",x$reconnected_ha,"ha")),
   sprintf("Gained %.4f ha, lost %.4f ha. Net change %+.4f ha.",x$gained_ha,x$lost_ha,x$net_ha),
   plotOutput("changeMap",height=310),
   p("Orange cut and purple fill overlay blue connected terrain, teal gains, red losses and yellow isolated lows. The surface and mapped channel cells stay fixed. Paths beyond reach edges are excluded."),
   p("Screening only. The DEM does not establish land ownership, habitat benefits, constructability or flood safety."),
   downloadButton("gradeCSV","Comparison CSV"),downloadButton("gradeTif","Elevation change GeoTIFF"))
 })
 output$changeMap<-renderPlot({
  a<-req(answer())$map
  par(mar=c(0,0,2,0))
  image(t(a[nrow(a):1,,drop=FALSE]),asp=nrow(a)/ncol(a),axes=FALSE,useRaster=TRUE,breaks=seq(-.5,7.5),
   col=c("white","#dae2de","#154e80","#0cb493","#d73444","#f58c18","#823dba","#efd561"),main="Proposed connectivity / North up")
 })
 output$gradeCSV<-downloadHandler("scenario.csv",function(file)write.csv(req(answer())$row,file,row.names=FALSE))
 output$gradeTif<-downloadHandler("change_m.tif",function(file)writeBin(req(answer())$tif,file))
 answer
}
