source("app.R",encoding="UTF-8")
testServer(server,{
 session$setInputs(flow=10,grain=16,critical=.045,adaptive=TRUE,station=11500,rise=.5,apply=1)
 stopifnot(result()$s==11500,length(output$caption)>0,nzchar(output$section$src))
 stopifnot(nzchar(output$long$src),nzchar(output$plan$src),nzchar(output$bendInfo))
 stopifnot(!is.null(output$hydro),!is.null(output$mobility))
 stopifnot(nzchar(output$reachMap$src),nzchar(output$reachTitle),nrow(scenarios())==20)
 theta <- result()$h$shields84
 session$setInputs(flow=20,apply=4)
 stopifnot(theta>0,abs(result()$h$shields84/theta-4)<1e-5)
 before <- result()$v[2]
 session$setInputs(rise=1,apply=2)
 stopifnot(result()$v[2]>before, result()$d$area_m2>0)
 stopifnot(scenarios()$rise_m[12]==1,scenarios()$rise_m[11]==.5)
 session$setInputs(adaptive=FALSE,station=15000,apply=3)
 stopifnot(result()$trial$summary$reach==16,scenarios()$rise_m[12]==1,result()$s==15000,result()$d$span_m<=100,!is.null(output$fg),!is.null(output$ra),nzchar(output$pools$src),!is.null(output$ratios))
})
cat("Shiny controls and plot passed\n")
