/** The query the page opened with: the auth client strips `?code=` as soon as it has tried to exchange it. */
export const landedSearch = typeof location === 'undefined' ? '' : location.search;
