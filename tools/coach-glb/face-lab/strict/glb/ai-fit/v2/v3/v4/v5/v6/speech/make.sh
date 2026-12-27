set -e
M=$(cd "$(dirname "$0")" && pwd)
node "$M/render.cjs"
cd "$M"
ffmpeg -loglevel error -y -framerate 30 -i frames/%04d.jpg -i voice.wav -c:v libx264 -preset fast -crf 16 -pix_fmt yuv420p -c:a aac -ar 44100 -b:a 160k -movflags +faststart Luna-V6-Speech.mp4
