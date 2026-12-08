const relayAccountProtocol = 'proteus-relay.v1';
const ticketPattern = /^[A-Za-z0-9_-]{1,900}\.[A-Za-z0-9_-]{86}$/;

export const usesAccountRelay = relay => new URL(relay).protocol === 'wss:';

// A fresh channel ID separates simultaneous connections to the same paired host.
// Only the one-use relay ticket reaches the websocket; the website sign-in stays local.
export class RelayAccess {
  constructor(requestGrant, { relay, role, host }) {
    if (typeof requestGrant !== 'function') throw new Error('Sign in to your website account to use the private relay.');
    this.requestGrant = requestGrant;
    this.binding = { relay, role, host, channel: globalThis.crypto.randomUUID() };
  }

  async ticket() {
    const value = await this.requestGrant(this.binding);
    if (typeof value?.ticket !== 'string' || !ticketPattern.test(value.ticket)) throw new Error('The website did not authorize this relay connection.');
    return value.ticket;
  }

  async protocols() {
    return [relayAccountProtocol, 'ticket.' + await this.ticket()];
  }

  maintain(socket, onFailure) {
    if (this.stopped || this.timer) return;
    const retry = async () => {
      if (this.stopped || socket.readyState !== 1) return;
      try {
        const ticket = await this.ticket();
        if (this.stopped || socket.readyState !== 1) return;
        socket.send(JSON.stringify({ type: 'relay.renew', ticket }));
        schedule(90_000);
      } catch (error) {
        if (this.stopped || socket.readyState !== 1) return;
        if ([401, 403, 409].includes(error.status) || error.sessionInvalid) onFailure(error);
        else schedule(10_000);
      }
    };
    const schedule = delay => {
      this.timer = setTimeout(retry, delay);
      this.timer.unref?.();
    };
    schedule(90_000);
  }

  stop() {
    this.stopped = true;
    clearTimeout(this.timer);
  }
}
