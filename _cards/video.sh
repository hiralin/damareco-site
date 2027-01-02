#!/bin/bash
# 手元の動画を、カードに登録できる形にする（中央を正方形に、1200×1200、H.264、音なし、15秒・4MBまで）。
# 使い方: _cards/video.sh 元の動画 出力.mp4
# shortcut: HDR の色は直さない。色が薄く見えるなら、先に SDR で書き出す
set -euo pipefail
stop() { echo "$1" >&2; exit 1; }

[ $# -eq 2 ] || stop "使い方: $0 元の動画 出力.mp4"
command -v ffmpeg >/dev/null && command -v ffprobe >/dev/null || stop "ffmpeg がありません。brew install ffmpeg で入れてください。"
[ -f "$1" ] || stop "元の動画が見つかりません: $1"
[[ "$2" == *.mp4 ]] || stop "出力の名前は .mp4 で終わるようにしてください。"
[ ! -e "$2" ] || stop "同じ名前のファイルがあります。別の名前にしてください: $2"

seconds=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$1") || stop "この動画は読めません: $1"
# 4MB の95%を長さで割る。短い動画は 8Mbps で止める
rate=$(awk -v s="$seconds" 'BEGIN { if (s <= 0) exit 1; if (s > 15) s = 15; r = 4000000 * 8 * 0.95 / s; if (r > 8000000) r = 8000000; printf "%d", r }') || stop "動画の長さが読めません: $1"

work=$(mktemp -d); trap 'rm -rf "$work"' EXIT
encode() {
  ffmpeg -nostdin -v error -y -i "$input" -map 0:v:0 -t 15 -vf "crop='min(iw,ih)':'min(iw,ih)',scale=1200:1200,setsar=1" -fpsmax 30 \
    -c:v libx264 -preset slow -pix_fmt yuv420p -b:v "$rate" -maxrate "$((rate * 2))" -bufsize "$((rate * 2))" -passlogfile "$work/pass" "$@"
}
input=$1
encode -pass 1 -f null /dev/null
encode -pass 2 -an -movflags +faststart "$work/card.mp4"
size=$(wc -c < "$work/card.mp4" | tr -d ' ')
[ "$size" -le 4000000 ] || stop "4MB に収まりませんでした。短くしてから、もう一度お試しください。"
mv "$work/card.mp4" "$2"
echo "できました: $2（${size} バイト）"
