FFmpeg ARM64 Essentials Shared Windows Build from https://github.com/tordona/ffmpeg-win-arm64

Version: ffmpeg-master-latest-essentials-shared-win-arm64

License: GPL v3

Source Code: https://github.com/FFmpeg/FFmpeg/commit/292e7e1b8fc673c66625c29ec5ca49a444489bf9

release-essentials-shared build configuration

source path               .
C compiler                gcc
C library                 mingw64
ARCH                      aarch64 (generic)
big-endian                no
runtime cpu detection     yes
NEON enabled              yes
DOTPROD enabled           yes
I8MM enabled              yes
ARM_AES enabled           yes
PMULL enabled             yes
EOR3 enabled              yes
SVE enabled               yes
SVE2 enabled              yes
SME enabled               yes
SME-I16I64 enabled        yes
SME2 enabled              yes
debug symbols             no
strip symbols             yes
optimize for size         no
optimizations             yes
static                    no
shared                    yes
network support           yes
threading support         pthreads
safe bitstream reader     yes
texi2html enabled         no
perl enabled              yes
pod2man enabled           yes
makeinfo enabled          yes
makeinfo supports HTML    yes
experimental features     yes
xmllint enabled           yes

External libraries:
avisynth                libopencore_amrwb       libwebp
bzlib                   libopenh264             libx264
gmp                     libopenjpeg             libx265
gnutls                  libopenmpt              libxml2
iconv                   libopus                 libxvid
libaom                  librubberband           libzimg
libass                  libspeex                libzmq
libfontconfig           libsrt                  lzma
libfreetype             libssh                  mediafoundation
libfribidi              libtheora               openal
libgme                  libvidstab              sdl2
libgsm                  libvmaf                 vapoursynth
libharfbuzz             libvo_amrwbenc          zlib
libmp3lame              libvorbis
libopencore_amrnb       libvpx

External libraries providing hardware acceleration:
amf                     d3d11va                 nvdec
cuda                    d3d12va                 nvenc
cuda_llvm               dxva2
cuvid                   ffnvcodec

Libraries:
avcodec                 avformat                swscale
avdevice                avutil
avfilter                swresample

Programs:
ffmpeg                  ffplay                  ffprobe

Enabled decoders:
aac                     fic                     pcm_u32be
aac_fixed               fits                    pcm_u32le
aac_latm                flac                    pcm_u8
aasc                    flashsv                 pcm_vidc
ac3                     flashsv2                pcx
ac3_fixed               flic                    pdv
acelp_kelvin            flv                     pfm
adpcm_4xm               fmvc                    pgm
adpcm_adx               fourxm                  pgmyuv
adpcm_afc               fraps                   pgssub
adpcm_agm               frwu                    pgx
adpcm_aica              ftr                     phm
adpcm_argo              g2m                     photocd
adpcm_circus            g723_1                  pictor
adpcm_ct                g728                    pixlet
adpcm_dtk               g729                    pjs
adpcm_ea                gdv                     png
adpcm_ea_maxis_xa       gem                     ppm
adpcm_ea_r1             gif                     prores
adpcm_ea_r2             gremlin_dpcm            prores_raw
adpcm_ea_r3             gsm                     prosumer
adpcm_ea_xas            gsm_ms                  psd
adpcm_g722              h261                    ptx
adpcm_g726              h263                    qcelp
adpcm_g726le            h263i                   qdm2
adpcm_ima_acorn         h263p                   qdmc
adpcm_ima_alp           h264                    qdraw
adpcm_ima_amv           h264_amf                qoa
adpcm_ima_apc           h264_cuvid              qoi
adpcm_ima_apm           hap                     qpeg
adpcm_ima_citrix        hca                     qtrle
adpcm_ima_cunning       hcom                    r10k
adpcm_ima_dat4          hdr                     r210
adpcm_ima_dk3           hevc                    ra_144
adpcm_ima_dk4           hevc_amf                ra_288
adpcm_ima_ea_eacs       hevc_cuvid              ralf
adpcm_ima_ea_sead       hnm4_video              rasc
adpcm_ima_escape        hq_hqa                  rawvideo
adpcm_ima_hvqm2         hqx                     realtext
adpcm_ima_hvqm4         huffyuv                 rka
adpcm_ima_iss           hymt                    rl2
adpcm_ima_magix         iac                     roq
adpcm_ima_moflex        idcin                   roq_dpcm
adpcm_ima_mtf           idf                     rpza
adpcm_ima_oki           iff_ilbm                rscc
adpcm_ima_pda           ilbc                    rtv1
adpcm_ima_qt            imc                     rv10
adpcm_ima_rad           imm4                    rv20
adpcm_ima_smjpeg        imm5                    rv30
adpcm_ima_ssi           imm6                    rv40
adpcm_ima_wav           indeo2                  rv60
adpcm_ima_ws            indeo3                  rw2
adpcm_ima_xbox          indeo4                  s302m
adpcm_ms                indeo5                  sami
adpcm_mtaf              interplay_acm           sanm
adpcm_n64               interplay_dpcm          sbc
adpcm_psx               interplay_video         scpr
adpcm_psxc              ipu                     screenpresso
adpcm_rhetorex          jacosub                 sdx2_dpcm
adpcm_sanyo             jpeg2000                sga
adpcm_sbpro_2           jpegls                  sgi
adpcm_sbpro_3           jv                      sgirle
adpcm_sbpro_4           kgv1                    sheervideo
adpcm_swf               kmvc                    shorten
adpcm_thp               lagarith                simbiosis_imx
adpcm_thp_le            lead                    sipr
adpcm_vima              libaom_av1              siren
adpcm_xa                libgsm                  smackaud
adpcm_xmd               libgsm_ms               smacker
adpcm_yamaha            libopencore_amrnb       smc
adpcm_zork              libopencore_amrwb       smvjpeg
agm                     libopenh264             snow
ahx                     libopus                 sol_dpcm
aic                     libspeex                sp5x
alac                    libvorbis               speedhq
alias_pix               libvpx_vp8              speex
als                     libvpx_vp9              srgc
amrnb                   loco                    srt
amrwb                   lscr                    ssa
amv                     m101                    stl
anm                     mace3                   subrip
ansi                    mace6                   subviewer
anull                   magicyuv                subviewer1
apac                    mdec                    sunrast
ape                     media100                svq1
apng                    metasound               svq3
aptx                    microdvd                tak
aptx_hd                 mimic                   targa
apv                     misc4                   targa_y216
arbc                    mjpeg                   tdsc
argo                    mjpeg_cuvid             text
ass                     mjpegb                  theora
asv1                    mlp                     thp
asv2                    mmvideo                 tiertexseqvideo
atrac1                  mobiclip                tiff
atrac3                  motionpixels            tmv
atrac3al                movtext                 truehd
atrac3p                 mp1                     truemotion1
atrac3pal               mp1float                truemotion2
atrac9                  mp2                     truemotion2rt
aura                    mp2float                truespeech
aura2                   mp3                     tscc
av1                     mp3adu                  tscc2
av1_amf                 mp3adufloat             tta
av1_cuvid               mp3float                twinvq
avrn                    mp3on4                  txd
avrp                    mp3on4float             ulti
avs                     mpc7                    utvideo
avui                    mpc8                    v210
bethsoftvid             mpeg1_cuvid             v210x
bfi                     mpeg1video              vb
bink                    mpeg2_cuvid             vble
binkaudio_dct           mpeg2video              vbn
binkaudio_rdft          mpeg4                   vc1
bintext                 mpeg4_cuvid             vc1_cuvid
bitpacked               mpegvideo               vc1image
bmp                     mpl2                    vcr1
bmv_audio               msa1                    vmdaudio
bmv_video               mscc                    vmdvideo
bonk                    msmpeg4v1               vmix
brender_pix             msmpeg4v2               vmnc
c93                     msmpeg4v3               vnull
cavs                    msnsiren                vorbis
cbd2_dpcm               msp2                    vp3
ccaption                msrle                   vp4
cdgraphics              mss1                    vp5
cdtoons                 mss2                    vp6
cdxl                    msvideo1                vp6a
cfhd                    mszh                    vp6f
cinepak                 mts2                    vp7
clearvideo              mv30                    vp8
cljr                    mvc1                    vp8_cuvid
cllc                    mvc2                    vp9
comfortnoise            mvdv                    vp9_amf
cook                    mvha                    vp9_cuvid
cpia                    mwsc                    vplayer
cri                     mxpeg                   vqa
cscd                    nellymoser              vqc
cyuv                    notchlc                 vvc
dca                     nuv                     wady_dpcm
dds                     on2avc                  wavarc
derf_dpcm               opus                    wavpack
dfa                     osq                     wbmp
dfpwm                   paf_audio               wcmv
dirac                   paf_video               webp
dnxhd                   pam                     webp_anim
dolby_e                 pbm                     webvtt
dpx                     pcm_alaw                wmalossless
dsd_lsbf                pcm_bluray              wmapro
dsd_lsbf_planar         pcm_dvd                 wmav1
dsd_msbf                pcm_dvda                wmav2
dsd_msbf_planar         pcm_f16le               wmavoice
dsicinaudio             pcm_f24le               wmv1
dsicinvideo             pcm_f32be               wmv2
dss_sp                  pcm_f32le               wmv3
dst                     pcm_f64be               wmv3image
dvaudio                 pcm_f64le               wnv1
dvbsub                  pcm_lxf                 wrapped_avframe
dvdsub                  pcm_mulaw               ws_snd1
dvvideo                 pcm_pamf                xan_dpcm
dxa                     pcm_s16be               xan_wc3
dxtory                  pcm_s16be_planar        xan_wc4
dxv                     pcm_s16le               xbin
eac3                    pcm_s16le_planar        xbm
eacmv                   pcm_s24be               xface
eamad                   pcm_s24daud             xl
eatgq                   pcm_s24le               xma1
eatgv                   pcm_s24le_planar        xma2
eatqi                   pcm_s32be               xpm
eightbps                pcm_s32le               xsub
eightsvx_exp            pcm_s32le_planar        xwd
eightsvx_fib            pcm_s64be               y41p
escape124               pcm_s64le               ylc
escape130               pcm_s8                  yop
evrc                    pcm_s8_planar           yuv4
exr                     pcm_sga                 zero12v
fastaudio               pcm_u16be               zerocodec
ffv1                    pcm_u16le               zlib
ffvhuff                 pcm_u24be               zmbv
ffwavesynth             pcm_u24le

Enabled encoders:
a64multi                h264_nvenc              pcm_s8_planar
a64multi5               hdr                     pcm_u16be
aac                     hevc_amf                pcm_u16le
aac_mf                  hevc_d3d12va            pcm_u24be
ac3                     hevc_mf                 pcm_u24le
ac3_fixed               hevc_nvenc              pcm_u32be
ac3_mf                  huffyuv                 pcm_u32le
adpcm_adx               jpeg2000                pcm_u8
adpcm_argo              jpegls                  pcm_vidc
adpcm_g722              libaom_av1              pcx
adpcm_g726              libgsm                  pdv
adpcm_g726le            libgsm_ms               pfm
adpcm_ima_alp           libmp3lame              pgm
adpcm_ima_amv           libopencore_amrnb       pgmyuv
adpcm_ima_apm           libopenh264             phm
adpcm_ima_qt            libopenjpeg             png
adpcm_ima_ssi           libopus                 ppm
adpcm_ima_wav           libspeex                prores
adpcm_ima_ws            libtheora               prores_aw
adpcm_ms                libvo_amrwbenc          prores_ks
adpcm_swf               libvorbis               qoi
adpcm_yamaha            libvpx_vp8              qtrle
alac                    libvpx_vp9              r10k
alias_pix               libwebp                 r210
amv                     libwebp_anim            ra_144
anull                   libx264                 rawvideo
apng                    libx264rgb              roq
aptx                    libx265                 roq_dpcm
aptx_hd                 libxvid                 rpza
ass                     ljpeg                   rv10
asv1                    magicyuv                rv20
asv2                    mjpeg                   s302m
av1_amf                 mlp                     sbc
av1_d3d12va             movtext                 sgi
av1_mf                  mp2                     smc
av1_nvenc               mp2fixed                snow
avrp                    mp3_mf                  speedhq
avui                    mpeg1video              srt
bitpacked               mpeg2video              ssa
bmp                     mpeg4                   subrip
cfhd                    msmpeg4v2               sunrast
cinepak                 msmpeg4v3               svq1
cljr                    msrle                   targa
comfortnoise            msvideo1                text
dca                     nellymoser              tiff
dfpwm                   opus                    truehd
dnxhd                   pam                     tta
dpx                     pbm                     ttml
dsd_msbf                pcm_alaw                utvideo
dvbsub                  pcm_bluray              v210
dvdsub                  pcm_dvd                 vbn
dvvideo                 pcm_f32be               vc2
dxv                     pcm_f32le               vnull
eac3                    pcm_f64be               vorbis
exr                     pcm_f64le               wavpack
ffv1                    pcm_mulaw               wbmp
ffvhuff                 pcm_s16be               webvtt
fits                    pcm_s16be_planar        wmav1
flac                    pcm_s16le               wmav2
flashsv                 pcm_s16le_planar        wmv1
flashsv2                pcm_s24be               wmv2
flv                     pcm_s24daud             wrapped_avframe
g723_1                  pcm_s24le               xbm
gif                     pcm_s24le_planar        xface
h261                    pcm_s32be               xsub
h263                    pcm_s32le               xwd
h263p                   pcm_s32le_planar        y41p
h264_amf                pcm_s64be               yuv4
h264_d3d12va            pcm_s64le               zlib
h264_mf                 pcm_s8                  zmbv

Enabled hwaccels:
av1_d3d11va             hevc_nvdec_cuarray      vc1_nvdec_cuarray
av1_d3d11va2            mjpeg_nvdec             vp8_nvdec
av1_d3d12va             mpeg1_nvdec             vp8_nvdec_cuarray
av1_dxva2               mpeg1_nvdec_cuarray     vp9_d3d11va
av1_nvdec               mpeg2_d3d11va           vp9_d3d11va2
av1_nvdec_cuarray       mpeg2_d3d11va2          vp9_d3d12va
h264_d3d11va            mpeg2_d3d12va           vp9_dxva2
h264_d3d11va2           mpeg2_dxva2             vp9_nvdec
h264_d3d12va            mpeg2_nvdec             vp9_nvdec_cuarray
h264_dxva2              mpeg2_nvdec_cuarray     wmv3_d3d11va
h264_nvdec              mpeg4_nvdec             wmv3_d3d11va2
h264_nvdec_cuarray      mpeg4_nvdec_cuarray     wmv3_d3d12va
hevc_d3d11va            vc1_d3d11va             wmv3_dxva2
hevc_d3d11va2           vc1_d3d11va2            wmv3_nvdec
hevc_d3d12va            vc1_d3d12va             wmv3_nvdec_cuarray
hevc_dxva2              vc1_dxva2
hevc_nvdec              vc1_nvdec

Enabled parsers:
aac                     dvdsub                  mpegaudio
aac_latm                evc                     mpegvideo
ac3                     ffv1                    opus
adx                     flac                    png
ahx                     ftr                     pnm
amr                     g723_1                  prores
apv                     g729                    prores_raw
av1                     gif                     qoi
avs2                    gsm                     rv34
avs3                    h261                    rw2
bmp                     h263                    sbc
cavsvideo               h264                    sipr
cook                    hdr                     tak
cri                     hevc                    vc1
dca                     ipu                     vorbis
dirac                   jpeg2000                vp3
dnxhd                   jpegxl                  vp8
dnxuc                   jpegxs                  vp9
dolby_e                 lcevc                   vvc
dpx                     misc4                   webp
dvaudio                 mjpeg                   xbm
dvbsub                  mlp                     xma
dvd_nav                 mpeg4video              xwd

Enabled demuxers:
aa                      iff                     pcm_f64le
aac                     ifv                     pcm_mulaw
aax                     ilbc                    pcm_s16be
ac3                     image2                  pcm_s16le
ac4                     image2_alias_pix        pcm_s24be
ace                     image2_brender_pix      pcm_s24le
acm                     image2pipe              pcm_s32be
act                     image_bmp_pipe          pcm_s32le
adf                     image_cri_pipe          pcm_s8
adp                     image_dds_pipe          pcm_u16be
ads                     image_dpx_pipe          pcm_u16le
adx                     image_exr_pipe          pcm_u24be
aea                     image_gem_pipe          pcm_u24le
afc                     image_gif_pipe          pcm_u32be
aiff                    image_hdr_pipe          pcm_u32le
aix                     image_j2k_pipe          pcm_u8
alp                     image_jpeg_pipe         pcm_vidc
amr                     image_jpegls_pipe       pdv
amrnb                   image_jpegxl_pipe       pjs
amrwb                   image_jpegxs_pipe       pmp
anm                     image_pam_pipe          pp_bnk
apac                    image_pbm_pipe          pva
apc                     image_pcx_pipe          pvf
ape                     image_pfm_pipe          qcp
apm                     image_pgm_pipe          qoa
apng                    image_pgmyuv_pipe       r3d
aptx                    image_pgx_pipe          rawvideo
aptx_hd                 image_phm_pipe          rcwt
apv                     image_photocd_pipe      realtext
aqtitle                 image_pictor_pipe       redspark
argo_asf                image_png_pipe          rka
argo_brp                image_ppm_pipe          rl2
argo_cvg                image_psd_pipe          rm
asf                     image_qdraw_pipe        roq
ass                     image_qoi_pipe          rpl
ast                     image_rw2_pipe          rsd
astc                    image_sgi_pipe          rso
au                      image_sunrast_pipe      rtp
av1                     image_svg_pipe          rtsp
avi                     image_tiff_pipe         s337m
avisynth                image_vbn_pipe          sacd
avr                     image_webp_pipe         sami
avs                     image_xbm_pipe          sap
avs2                    image_xpm_pipe          sbc
avs3                    image_xwd_pipe          sbg
bethsoftvid             imf                     scc
bfi                     ingenient               scd
bfstm                   ipmovie                 sdns
bink                    ipu                     sdp
binka                   ircam                   sdr2
bintext                 iss                     sds
bit                     iv8                     sdx
bitpacked               ivf                     segafilm
bmv                     ivr                     ser
boa                     jacosub                 sga
bonk                    jpeg_mpf                shorten
brstm                   jpegxl_anim             siff
c93                     jv                      simbiosis_imx
caf                     ktx                     sln
cavsvideo               kux                     smacker
cdg                     kvag                    smjpeg
cdxl                    laf                     smush
cine                    lc3                     sol
codec2                  lcevc                   sox
codec2raw               libgme                  spdif
concat                  libopenmpt              srt
dash                    live_flv                stl
data                    lmlm4                   str
daud                    loas                    subviewer
dcstr                   lrc                     subviewer1
derf                    luodat                  sup
dfa                     lvf                     svag
dfpwm                   lxf                     svs
dhav                    m4v                     swf
dirac                   matroska                tak
dnxhd                   mca                     tedcaptions
dsf                     mcc                     thp
dsicin                  mgsts                   threedostr
dss                     microdvd                tiertexseq
dts                     mjpeg                   tmv
dtshd                   mjpeg_2000              truehd
dv                      mlp                     tta
dvbsub                  mlv                     tty
dvbtxt                  mm                      txd
dxa                     mmf                     ty
ea                      mods                    usm
ea_cdata                moflex                  v210
eac3                    mov                     v210x
epaf                    mp3                     vag
evc                     mpc                     vapoursynth
ffmetadata              mpc8                    vc1
filmstrip               mpegps                  vc1t
fits                    mpegts                  vividas
flac                    mpegtsraw               vivo
flic                    mpegvideo               vmd
flv                     mpjpeg                  vobsub
fourxm                  mpl2                    voc
frm                     mpsub                   vpk
fsb                     msf                     vplayer
fwse                    msnwc_tcp               vqf
g722                    msp                     vvc
g723_1                  mtaf                    w64
g726                    mtv                     wady
g726le                  musx                    wav
g728                    mv                      wavarc
g729                    mvi                     wc3
gdv                     mvr                     webm_dash_manifest
genh                    mxf                     webp_anim
gif                     mxg                     webvtt
gsm                     nc                      wsaud
gxf                     nistsphere              wsd
h261                    nsp                     wsvqa
h263                    nsv                     wtv
h264                    nut                     wv
hca                     nuv                     wve
hcom                    obu                     xa
hevc                    ogg                     xbin
hls                     oma                     xmd
hnm                     osq                     xmv
hxvs                    paf                     xvag
iamf                    pcm_alaw                xwma
ico                     pcm_f32be               yop
idcin                   pcm_f32le               yuv4mpegpipe
idf                     pcm_f64be

Enabled muxers:
a64                     h264                    pcm_s16be
ac3                     hash                    pcm_s16le
ac4                     hds                     pcm_s24be
adts                    hevc                    pcm_s24le
adx                     hls                     pcm_s32be
aea                     iamf                    pcm_s32le
aiff                    ico                     pcm_s8
alp                     ilbc                    pcm_u16be
amr                     image2                  pcm_u16le
amv                     image2pipe              pcm_u24be
apm                     ipod                    pcm_u24le
apng                    ircam                   pcm_u32be
aptx                    ismv                    pcm_u32le
aptx_hd                 iterm2                  pcm_u8
apv                     ivf                     pcm_vidc
argo_asf                jacosub                 pdv
argo_cvg                jpeg_mpf                psp
asf                     ktx                     rawvideo
asf_stream              kvag                    rcwt
ass                     latm                    rm
ast                     lc3                     roq
astc                    lcevc                   rso
au                      lrc                     rtp
avi                     m4v                     rtp_mpegts
avif                    matroska                rtsp
avm2                    matroska_audio          sap
avs2                    mcc                     sbc
avs3                    md5                     scc
bit                     microdvd                segafilm
caf                     mjpeg                   segment
cavsvideo               mkvtimestamp_v2         smjpeg
codec2                  mlp                     smoothstreaming
codec2raw               mmf                     sox
crc                     mov                     spdif
dash                    mp2                     spx
data                    mp3                     srt
daud                    mp4                     stream_segment
dfpwm                   mpeg1system             streamhash
dirac                   mpeg1vcd                sup
dnxhd                   mpeg1video              swf
dts                     mpeg2dvd                tee
dv                      mpeg2svcd               tg2
eac3                    mpeg2video              tgp
evc                     mpeg2vob                truehd
f4v                     mpegts                  tta
ffmetadata              mpjpeg                  ttml
fifo                    mxf                     uncodedframecrc
filmstrip               mxf_d10                 vc1
fits                    mxf_opatom              vc1t
flac                    null                    voc
flv                     nut                     vvc
framecrc                obu                     w64
framehash               oga                     wav
framemd5                ogg                     webm
g722                    ogv                     webm_chunk
g723_1                  oma                     webm_dash_manifest
g726                    opus                    webp
g726le                  pcm_alaw                webvtt
gif                     pcm_f32be               whip
gsm                     pcm_f32le               wsaud
gxf                     pcm_f64be               wtv
h261                    pcm_f64le               wv
h263                    pcm_mulaw               yuv4mpegpipe

Enabled protocols:
async                   httpproxy               rtmps
cache                   https                   rtmpt
concat                  icecast                 rtmpte
concatf                 ipfs_gateway            rtmpts
crypto                  ipns_gateway            rtp
data                    libsrt                  shared
dtls                    libssh                  srtp
fd                      libzmq                  subfile
ffrtmpcrypt             md5                     tcp
ffrtmphttp              mmsh                    tee
file                    mmst                    tls
ftp                     pipe                    udp
gopher                  prompeg                 udplite
gophers                 rtmp                    windows_handle
http                    rtmpe

Enabled filters:
a3dscope                crossfeed               pal100bars
aap                     crystalizer             pal75bars
abench                  cue                     palettegen
abitscope               curves                  paletteuse
acompressor             datascope               pan
acontrast               dblur                   perlin
acopy                   dcshift                 perms
acrossfade              dctdnoiz                perspective
acrossover              ddagrab                 phase
acrusher                deband                  photosensitivity
acue                    deblock                 pixdesctest
addroi                  decimate                pixelize
adeclick                deconvolve              pixscope
adeclip                 dedot                   pp7
adecorrelate            deesser                 premultiply
adelay                  deflate                 premultiply_dynamic
adenorm                 deflicker               prewitt
aderivative             deinterlace_d3d12       pseudocolor
adrawgraph              dejudder                psnr
adrc                    delogo                  pullup
adynamicequalizer       deshake                 qp
adynamicsmooth          despill                 random
aecho                   detelecine              readeia608
aemphasis               dialoguenhance          readvitc
aeval                   dilation                realtime
aevalsrc                displace                remap
aexciter                doubleweave             removegrain
afade                   drawbox                 removelogo
afdelaysrc              drawgraph               repeatfields
afftdn                  drawgrid                replaygain
afftfilt                drawtext                reverse
afir                    drmeter                 rgbashift
afireqsrc               dynaudnorm              rgbtestsrc
afirsrc                 earwax                  roberts
aformat                 ebur128                 rotate
afreqshift              edgedetect              rubberband
afwtdn                  elbg                    sab
agate                   entropy                 scale
agraphmonitor           epx                     scale2ref
ahistogram              eq                      scale_cuda
aiir                    equalizer               scale_d3d11
aintegral               erosion                 scale_d3d12
ainterleave             estdif                  scdet
alatency                exposure                scharr
alimiter                extractplanes           scroll
allpass                 extrastereo             segment
allrgb                  fade                    select
allyuv                  feedback                selectivecolor
aloop                   fftdnoiz                sendcmd
alphaextract            fftfilt                 separatefields
alphamerge              field                   setdar
amerge                  fieldhint               setfield
ametadata               fieldmatch              setparams
amf_capture             fieldorder              setpts
amix                    fillborders             setrange
amovie                  find_rect               setsar
amplify                 firequalizer            settb
amultiply               flanger                 shear
anequalizer             floodfill               showcqt
anlmdn                  format                  showcwt
anlmf                   fps                     showfreqs
anlms                   framepack               showinfo
anoisesrc               framerate               showpalette
anull                   framestep               showspatial
anullsink               frc_amf                 showspectrum
anullsrc                freezedetect            showspectrumpic
apad                    freezeframes            showvolume
aperms                  fspp                    showwaves
aphasemeter             fsync                   showwavespic
aphaser                 gainmap                 shuffleframes
aphaseshift             gblur                   shufflepixels
apsnr                   geq                     shuffleplanes
apsyclip                gfxcapture              sidechaincompress
apulsator               gradfun                 sidechaingate
arealtime               gradients               sidedata
aresample               graphmonitor            sierpinski
areverse                grayworld               signalstats
arls                    greyedge                signature
arnndn                  guided                  silencedetect
asdr                    haas                    silenceremove
asegment                haldclut                sinc
aselect                 haldclutsrc             sine
asendcmd                hdcd                    siti
asetnsamples            headphone               smartblur
asetpts                 hflip                   smptebars
asetrate                highpass                smptehdbars
asettb                  highshelf               sobel
ashowinfo               hilbert                 spectrumsynth
asidedata               histeq                  speechnorm
asisdr                  histogram               split
asoftclip               hqdn3d                  spp
aspectralstats          hqx                     sr_amf
asplit                  hstack                  ssim
ass                     hsvhold                 ssim360
astats                  hsvkey                  stereo3d
astreamselect           hue                     stereotools
asubboost               huesaturation           stereowiden
asubcut                 hwdownload              streamselect
asupercut               hwmap                   subtitles
asuperpass              hwupload                super2xsai
asuperstop              hwupload_cuda           superequalizer
atadenoise              hysteresis              surround
atempo                  identity                swaprect
atilt                   idet                    swapuv
atrim                   il                      tblend
avectorscope            inflate                 telecine
avgblur                 interlace               testsrc
avsynctest              interleave              testsrc2
axcorrelate             join                    thistogram
azmq                    kerndeint               threshold
backgroundkey           kirsch                  thumbnail
bandpass                lagfun                  thumbnail_cuda
bandreject              latency                 tile
bass                    latticepal              tiltandshift
bbox                    lenscorrection          tiltshelf
bench                   libvmaf                 tinterlace
bilateral               life                    tlut2
bilateral_cuda          limitdiff               tmedian
biquad                  limiter                 tmidequalizer
bitplanenoise           loop                    tmix
blackdetect             loudnorm                tonemap
blackframe              lowpass                 tpad
blend                   lowshelf                transpose
blockdetect             lumakey                 transpose_cuda
blurdetect              lut                     treble
bm3d                    lut1d                   tremolo
boxblur                 lut2                    trim
bwdif                   lut3d                   unpremultiply
bwdif_cuda              lutrgb                  unsharp
cas                     lutyuv                  untile
ccrepack                mandelbrot              uspp
cellauto                maskedclamp             v360
channelmap              maskedmax               vaguedenoiser
channelsplit            maskedmerge             varblur
chorus                  maskedmin               vectorscope
chromahold              maskedthreshold         vflip
chromakey               maskfun                 vfrdet
chromakey_cuda          mcdeint                 vibrance
chromanr                mcompand                vibrato
chromashift             median                  vidstabdetect
ciescope                mergeplanes             vidstabtransform
codecview               mestimate               vif
color                   mestimate_d3d12         vignette
colorbalance            metadata                virtualbass
colorchannelmixer       midequalizer            vmafmotion
colorchart              minterpolate            volume
colorcontrast           mix                     volumedetect
colorcorrect            monochrome              vpp_amf
colordetect             morpho                  vqe_amf
colorhold               movie                   vstack
colorize                mpdecimate              w3fdif
colorkey                mptestsrc               waveform
colorlevels             msad                    weave
colormap                multiply                xbr
colormatrix             negate                  xcorrelate
colorspace              nlmeans                 xfade
colorspace_cuda         nnedi                   xmedian
colorspectrum           noformat                xpsnr
colortemperature        noise                   xstack
compand                 normalize               yadif
compensationdelay       null                    yadif_cuda
concat                  nullsink                yaepblur
convolution             nullsrc                 yuvtestsrc
convolve                oscilloscope            zmq
copy                    overlay                 zoneplate
corr                    overlay_cuda            zoompan
cover_rect              owdenoise               zscale
crop                    pad
cropdetect              pad_cuda

Enabled bsfs:
aac_adtstoasc           h264_mp4toannexb        pgs_frame_merge
ahx_to_mp2              h264_redundant_pps      prores_metadata
apv_metadata            hapqa_extract           remove_extradata
av1_frame_merge         hevc_metadata           setts
av1_frame_split         hevc_mp4toannexb        showinfo
av1_metadata            imx_dump_header         side_data
chomp                   jpegapp                 smpte436m_to_eia608
dca_core                lcevc_merge             text2movsub
dovi_rpu                lcevc_metadata          trace_headers
dovi_split              media100_to_mjpegb      trim
dts2pts                 mjpeg2jpeg              truehd_core
dump_extradata          mjpega_dump_header      vp9_metadata
dv_error_marker         mov2textsub             vp9_raw_reorder
eac3_core               mpeg2_metadata          vp9_superframe
eia608_to_smpte436m     mpeg4_unpack_bframes    vp9_superframe_split
evc_frame_merge         noise                   vvc_metadata
extract_extradata       null                    vvc_mp4toannexb
filter_units            opus_metadata
h264_metadata           pcm_rechunk

Enabled indevs:
dshow                   lavfi                   vfwcap
gdigrab                 openal

Enabled outdevs:

License: GPL version 3 or later


----------------------------------------
External Libraries:

Name            : amf-headers
Version         : 1.5.3-1
Description     : Header files for AMD Advanced Media Framework

Name            : aom
Version         : 3.15.3-1
Description     : AV1 codec library

Name            : ffnvcodec-headers
Version         : 13.0.19.0-1
Description     : FFmpeg version of headers required to interface with Nvidias codec APIs

Name            : ffnvcodec-headers
Version         : 13.0.19.0-1
Description     : FFmpeg version of headers required to interface with Nvidias codec APIs

Name            : ffnvcodec-headers
Version         : 13.0.19.0-1
Description     : FFmpeg version of headers required to interface with Nvidias codec APIs

Name            : ffnvcodec-headers
Version         : 13.0.19.0-1
Description     : FFmpeg version of headers required to interface with Nvidias codec APIs

Name            : ffnvcodec-headers
Version         : 13.0.19.0-1
Description     : FFmpeg version of headers required to interface with Nvidias codec APIs

Name            : fontconfig
Version         : 2.18.3-1
Description     : A library for configuring and customizing font access

Name            : freetype
Version         : 2.15.0-1
Description     : TrueType font rendering library

Name            : fribidi
Version         : 1.0.18-1
Description     : A Free Implementation of the Unicode Bidirectional Algorithm

Name            : gmp
Version         : 6.3.0-2
Description     : A free library for arbitrary precision arithmetic

Name            : gnutls
Version         : 3.8.14-1
Description     : A library which provides a secure layer over a reliable transport layer

Name            : gsm
Version         : 1.0.24-1
Description     : Shared libraries for GSM 06.10 lossy speech compression

Name            : harfbuzz
Version         : 15.1.0-1
Description     : OpenType text shaping engine (mingw-w64)

Name            : lame
Version         : 4.0-1
Description     : A high quality MPEG Audio Layer III (MP3) encoder

Name            : libass
Version         : 0.17.5-1
Description     : A portable library for SSA/ASS subtitles rendering

Name            : libgme
Version         : 0.6.6-1
Description     : Video game music file emulation/playback library

Name            : libopenmpt
Version         : 0.8.10-1
Description     : A cross-platform C++ and C library to decode tracked music files (modules) into a raw PCM audio stream

Name            : libssh
Version         : 0.12.2-1
Description     : Library for accessing ssh client services through C libraries

Name            : libtheora
Version         : 1.2.0-2
Description     : An open video codec developed by the Xiph.org

Name            : libvorbis
Version         : 1.3.7-3
Description     : Vorbis codec library

Name            : libvpx
Version         : 1.17.0-1
Description     : The VP8/VP9 Codec SDK

Name            : libwebp
Version         : 1.6.0-1
Description     : A library to encode and decode images in WebP format

Name            : libx264
Version         : 0.165.r3222.b35605a-3
Description     : Library for encoding H264/AVC video streams

Name            : openal
Version         : 1.25.2-1
Description     : OpenAL audio library for use with opengl

Name            : opencore-amr
Version         : 0.1.6-1
Description     : Open source implementation of the Adaptive Multi Rate (AMR) speech codec

Name            : opencore-amr
Version         : 0.1.6-1
Description     : Open source implementation of the Adaptive Multi Rate (AMR) speech codec

Name            : openh264
Version         : 2.7.0-1
Description     : Library for encoding/decoding H264/AVC video streams

Name            : openjpeg2
Version         : 2.5.4-2
Description     : An open source JPEG 2000 codec

Name            : opus
Version         : 1.6.1-2
Description     : Codec designed for interactive speech and audio transmission over the Internet

Name            : qt6-multimedia-wmf
Version         : 6.12.1-1
Description     : Windows Media Foundation backend for qt6-multimedia

Name            : rubberband
Version         : 4.0.0-1
Description     : High quality software library for audio time-stretching and pitch-shifting.

Name            : sdl2-compat
Version         : 2.32.74-6
Description     : An SDL2 compatibility layer that uses SDL3 behind the scenes

Name            : speex
Version         : 1.2.1-1
Description     : A free codec for free speech

Name            : srt
Version         : 1.5.7-2
Description     : Secure Reliable Transport (SRT)

Name            : vapoursynth
Version         : 65-8
Description     : A video processing framework with simplicity in mind

Name            : vid.stab
Version         : 1.1.2-1
Description     : Video stabilization library

Name            : vmaf
Version         : 3.2.1-1
Description     : Perceptual video quality assessment algorithm based on multi-method fusion

Name            : vo-amrwbenc
Version         : 0.1.3-2
Description     : VisualOn Adaptive Multi Rate Wideband (AMR-WB) encoder

Name            : x265
Version         : 4.3-1
Description     : Open Source H265/HEVC video encoder

Name            : xvidcore
Version         : 1.3.7-5
Description     : XviD is an open source MPEG-4 video codec

Name            : zeromq
Version         : 4.3.5-5
Description     : Fast messaging system built on sockets, C and C++ bindings. aka 0MQ, ZMQ

Name            : zimg
Version         : 3.0.6-3
Description     : Scaling, colorspace conversion, and dithering library

