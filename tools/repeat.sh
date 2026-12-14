#!/bin/sh
set -eu
d=${1:?Pass a private directory with rally.mp4, rally2.mp4 and br.mp4}
for pass in 1 2;do
  for key in rally rally2 br;do
    if [ "$key" = br ];then set -- - 20;else set -- "tests/courts/$key.json";fi
    node tools/scan.mjs "$d/$key.mp4" "$d/$key-$pass" "$@" > "$d/$key-$pass.log"
  done
done
node tools/compare.mjs "$d"
