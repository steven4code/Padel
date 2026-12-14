// Generate a private assignment image. Numbering is the exact order used by review.json.
import fs from 'node:fs';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {videoKey} from '../dist/client/protocol.mjs';
const [video,dir]=process.argv.slice(2);
if(!video||!dir)throw Error('node tools/seed.mjs video.mp4 out');
const raw=JSON.parse(fs.readFileSync(join(dir,'result.json')));
if(raw.videoKey&&raw.videoKey!==await videoKey(await fs.openAsBlob(video)))throw Error('Wrong recording');
const boxes=raw.boxes[Math.round(raw.seed_time_s*raw.playback_hz)];
if(boxes.length!==4||!boxes.every(Boolean))throw Error('Four simultaneous detections required');
const filters=['scale=1280:-2'];
for(const [i,[l,t,r,b]] of boxes.entries()){
 const x=Math.max(0,Math.min(.96,(l+r)/2-.015)),y=Math.max(0,t-.058);
 filters.push(`drawbox=x=iw*${l}:y=ih*${t}:w=iw*${r-l}:h=ih*${b-t}:color=yellow:t=3`,
  `drawtext=text=${i+1}:x=w*${x}+5:y=h*${y}+5:fontsize=28:fontcolor=white:box=1:boxcolor=black:boxborderw=4`);
}
execFileSync('ffmpeg',['-v','error','-y','-ss',String(raw.seed_time_s),'-i',video,'-vf',filters.join(','),'-frames:v','1',join(dir,'seed.jpg')]);
