import { runEventsCommand } from './events-cli';
import { runPeopleCommand } from './people-cli';
import { runCollectionsCommand } from './collections-cli';

function usage(): void {
  console.error(`用法：
  npm run people:check
  npm run people:format
  npm run people:new -- <topic> <id>
  npm run events:check
  npm run events:format
  npm run events:new -- <id>
  npm run collections:check
  npm run collections:format
  npm run collections:new -- <id>
  npm run collections:gaps [--audit] [--json]`);
  process.exit(1);
}

const [domain, ...rest] = process.argv.slice(2);
if (domain === 'people') runPeopleCommand(rest);
else if (domain === 'events') runEventsCommand(rest);
else if (domain === 'collections') runCollectionsCommand(rest);
else usage();
