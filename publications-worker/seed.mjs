// Create initial cache via the same validated upstream refresh used by the Worker.
import {refresh} from './worker.mjs';
let snapshot;
const env = {PUBLICATIONS_CACHE:{get:async()=>undefined,put:async(_key,data)=>{snapshot=data;}}};
await refresh(env);
if (!snapshot) throw new Error('No verified snapshot');
process.stdout.write(snapshot);
