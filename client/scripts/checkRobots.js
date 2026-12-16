// Checks which well-known review sites allow Claude's agents in robots.txt,
// so NO_AI_OUTLETS in pipeline/config.js stays current. Free; no AI calls.
//   npm run check-robots
import { robotsAllows } from '../pipeline/robots.js';
import { NO_AI_OUTLETS } from '../pipeline/config.js';

const OTHERS = ['tomsguide.com', 'techradar.com', 'rtings.com', 'engadget.com', 'whathifi.com', 'soundguys.com', 'tomshardware.com',
  'notebookcheck.net', 'laptopmag.com', 'techgearlab.com', 'outdoorgearlab.com', 'musicradar.com', 'soundonsound.com', 'foodnetwork.com', 'consumerreports.org'];
for (const host of [...NO_AI_OUTLETS, ...OTHERS]) {
  const ok = await robotsAllows(`https://www.${host}/reviews/example`).catch(() => null);
  const listed = NO_AI_OUTLETS.includes(host);
  const note = ok === null ? 'could not check' : ok === !listed ? 'as expected' : listed ? 'NOW ALLOWS: remove from NO_AI_OUTLETS' : 'NOW BLOCKS: add to NO_AI_OUTLETS';
  console.log(`${ok ? 'allows ' : 'blocks '} ${host.padEnd(22)} ${note}`);
}
