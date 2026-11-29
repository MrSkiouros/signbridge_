#!/bin/sh
# Convert dataset videos that the browser cannot decode (e.g. HEVC/H.265 from phones) to H.264,
# in place, keeping the same file names so GSLW.csv still matches. Needs ffmpeg (sudo apt install ffmpeg).
#   sh gslw_convert.sh ~/Downloads/GSLW/gslw_videos
DIR="${1:-.}"
find "$DIR" -type f \( -iname '*.mp4' -o -iname '*.mov' -o -iname '*.mkv' -o -iname '*.avi' -o -iname '*.m4v' \) | while IFS= read -r f; do
  codec=$(ffprobe -v error -select_streams v:0 -show_entries stream=codec_name -of csv=p=0 "$f" </dev/null)
  if [ "$codec" = "h264" ] || [ "$codec" = "vp8" ] || [ "$codec" = "vp9" ] || [ "$codec" = "av1" ]; then echo "ok    $f ($codec)"; continue; fi
  tmp="${f%.*}.tmp-h264.mp4"
  if ffmpeg -nostdin -loglevel error -y -i "$f" -map 0:v:0 -c:v libx264 -preset veryfast -crf 23 -pix_fmt yuv420p -an "$tmp"; then
    case "$f" in *.mp4|*.MP4) mv "$tmp" "$f";; *) mv "$tmp" "${f%.*}.mp4"; rm -f "$f";; esac
    echo "fixed $f (was $codec)"
  else rm -f "$tmp"; echo "FAIL  $f"; fi
done
