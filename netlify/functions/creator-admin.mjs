import nodeHandler from '../../api/creator-admin.js';
import {adapter} from '../../server/creators/netlify.mjs';
export const handler = adapter(nodeHandler);
