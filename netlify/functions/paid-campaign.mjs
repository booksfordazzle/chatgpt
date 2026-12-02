import nodeHandler from '../../api/paid-campaign.js';
import {adapter} from '../../server/creators/netlify.mjs';
export const handler=adapter(nodeHandler);
