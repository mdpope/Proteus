export async function websiteRelayGrant(account, binding) {
    if (!/^[a-f0-9]{64}$/.test(account || '')) throw new Error('Sign in to the website before connecting to the private relay.');
    const response = await fetch('/remote/relay-grant?' + new URLSearchParams(binding), {
        headers: {Accept:'application/json','X-Proteus-Account':account},
        credentials:'same-origin',cache:'no-store',redirect:'manual',signal:AbortSignal.timeout(10_000)
    });
    if ([0,401,409].includes(response.status) || response.type === 'opaqueredirect') {
        throw Object.assign(new Error('Website sign-in changed or expired. Sign in again before connecting.'), {sessionInvalid:true});
    }
    if (!response.ok) {
        const message = response.status === 403 ? 'This website account is not authorized for the selected relay.' : 'The website could not verify private relay access. Try again.';
        throw Object.assign(new Error(message), {status:response.status});
    }
    return response.json();
}
