export function googleSearchAddress(value) {
    try {
        const url=new URL(value);
        return url.origin==='https://www.google.com'&&url.pathname==='/search'&&!url.username&&!url.password&&url.searchParams.has('q') ? url.href : null;
    } catch {return null;}
}

// Web navigation opens outside the app shell, as ordinary website tabs do.
export function launchLookupSearch(url) {
    const address=googleSearchAddress(url);
    if (!address) throw Error('Choose a Google search address.');
    window.open(address,'_blank','noopener,noreferrer');
}

export function lookupSearchLink(url) {
    const link=document.createElement('a');
    link.href=googleSearchAddress(url)||'#';link.target='_blank';link.rel='noopener noreferrer';
    link.textContent='Open Google results';
    return link;
}
