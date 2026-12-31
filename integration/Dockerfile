FROM debian:trixie-slim
ENV DEBIAN_FRONTEND=noninteractive LANG=C.UTF-8 PYTHONPATH=/opt/ra/src PYTHONDONTWRITEBYTECODE=1
RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates curl python3-rasterio python3-scipy python3-shapely python3-pyproj \
    python3-pandas python3-openpyxl python3-geopandas r-base-core r-cran-shiny r-cran-assertthat \
    && rm -rf /var/lib/apt/lists/*
ARG FG=89eb1b8fe0e1bab2f5b21bdc098c66c1184c26d3
ARG RA=23d1531ea13f188873259d5df7e63936f176d4c8
RUN mkdir -p /opt/fluvgeo /opt/ra && \
    curl -fsSL --retry 3 "https://codeload.github.com/FluvialGeomorph/fluvgeo/tar.gz/$FG" -o /tmp/fg.tgz && \
    tar -xzf /tmp/fg.tgz --strip-components=1 -C /opt/fluvgeo && \
    curl -fsSL --retry 3 "https://codeload.github.com/RiverArchitect/riverarchitect/tar.gz/$RA" -o /tmp/ra.tgz && \
    tar -xzf /tmp/ra.tgz --strip-components=1 -C /opt/ra && rm /tmp/fg.tgz /tmp/ra.tgz
WORKDIR /srv/lab
COPY ipswich.js ipswich-corridor.tif ipswich-corridor.geojson ./
COPY integration/*.py ./
RUN python3 drain.py ipswich-corridor.tif . && python3 terrain.py ipswich-corridor.tif ipswich-corridor.geojson /opt/ipswich
COPY integration/*.R ./
RUN Rscript check.R && python3 restoration.py /opt/ipswich && python3 fish.py /opt/ipswich && python3 life.py /opt/ipswich
USER 10001:10001
RUN Rscript server-test.R
EXPOSE 3838
HEALTHCHECK --interval=30s --timeout=5s CMD curl -fsS http://127.0.0.1:3838/ || exit 1
CMD ["Rscript","-e","shiny::runApp('/srv/lab',host='0.0.0.0',port=3838,launch.browser=FALSE)"]
