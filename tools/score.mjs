import {matchComparison} from '../dist/client/comparison.mjs';
import {reviewGaps} from '../dist/client/audit.mjs';
// The same scorer runs in the browser. No point inferred from a detection.
import fs from 'node:fs';
import {join} from 'node:path';
import {score,profiles,checkFinal} from '../dist/client/match.mjs';
import {liveView} from '../dist/client/live.mjs';
import {activity} from '../dist/client/signals.mjs';
const [dir,file,past]=process.argv.slice(2);
if(!dir||!file)throw Error('node tools/score.mjs scan-directory review.json [history.json]');
const read=path=>JSON.parse(fs.readFileSync(path,'utf8'));
const raw=read(join(dir,'result.json')),pose=read(join(dir,'poses.json'));
const log=read(file),history=past?read(past):[];
if(raw.players.length!==4||raw.expected_count!==4)throw Error('Four players required');
if(raw.videoKey&&log.videoKey!==raw.videoKey)throw Error('Use the videoKey of this exact recording');
if(!Array.isArray(log.roster)||log.roster.length!==4||!log.roster.every(x=>typeof x==='string'&&x.trim())||new Set(log.roster).size!==4)throw Error('Confirm all four player IDs');
const r=score(log,raw.duration_s,history);
if(log.final===true)checkFinal(log);
const v=liveView(raw,pose,log.points);
const motion=activity(v.data,v.pose);
const spatial=v.data.players.map(({foot_coverage,heat_seconds,heat_samples,zone_shares},i)=>({
  ...motion.players[i],foot_coverage,...(raw.calibrated?{heat_seconds,zone_shares}:{heat_samples})
}));
const result={id:log.id,duration:log.duration,roster:log.roster,final:log.final===true,calibrated:raw.calibrated,
  ...r,comparison:matchComparison(r),spatial,audit:log.audit??null,reviewGaps:reviewGaps(log,raw.signals?.hints),profiles:[...profiles([...history,log]).values()]};
fs.writeFileSync(join(dir,'report.json'),JSON.stringify(result,null,2));
console.log(JSON.stringify({points:log.points.length,known:r.known,seconds:r.live,best:r.best,eligible:r.eligible}));
