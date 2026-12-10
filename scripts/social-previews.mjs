// Reviewed article artwork; shared with its translated counterpart.
export const articleSocialImages = Object.fromEntries([
 'ancestral-ingredients','chios-mastic-skincare','hippocrates-tallow-mastic',
 'tallow-safety','tallow-science','tallow-skincare','thirty-days','what-is-tallow'
].flatMap(slug=>['','en/'].map(prefix=>[`${prefix}blog/${slug}.html`, `/assets/social/${prefix?'en-':''}${slug}.png`])));
