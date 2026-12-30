source("app.R",encoding="UTF-8")
testServer(server,{
 session$setInputs(station=5000,rise=.5,apply=1)
 stopifnot(result()$s==5000,length(output$caption)>0,nzchar(output$section$src))
 before <- result()$v[2]
 session$setInputs(rise=1,apply=2)
 stopifnot(result()$v[2]>before, result()$d$area_m2>0)
 session$setInputs(station=15000,apply=3)
 stopifnot(result()$s==15000,!is.null(output$fg),!is.null(output$ra),nzchar(output$pools$src),!is.null(output$ratios))
})
cat("Shiny controls and plot passed\n")
