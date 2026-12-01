import nodeHandler from '../../api/creator-attribution.js';
import {adapter} from '../../server/creators/netlify.mjs';
export const handler = adapter(nodeHandler);
