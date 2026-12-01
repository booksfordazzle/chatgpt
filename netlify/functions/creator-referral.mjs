import nodeHandler from '../../api/creator-referral.js';
import {adapter} from '../../server/creators/netlify.mjs';
export const handler = adapter(nodeHandler);
