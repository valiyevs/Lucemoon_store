import { hmac, randomToken } from './crypto.js';
// While no bank is connected on the live site: orders are cash on delivery only, and nothing can be marked as paid by card.
export class NoCardPayment {
  constructor() { this.name = 'none'; }
  async createPayment() { throw new Error('no card payments'); }
  async verifyWebhook() { return false; }
  async refund() { throw new Error('no card payments'); }
}
/**
 * PaymentProvider interface (a real Azerbaijani acquirer/aggregator plugs in here later):
 *   createPayment({paymentId, amountQ, description}) -> {providerRef, redirectUrl}
 *   verifyWebhook(rawBody, signature) -> boolean
 *   refund(providerRef, amountQ) -> {ok}
 * Card data never touches the platform: the buyer pays on the provider's hosted page.
 */
export class MockPaymentProvider {
  constructor(secret = 'mock-webhook-secret') { this.name = 'mock'; this.secret = secret; }
  async createPayment() {
    const providerRef = 'mock_' + randomToken(16);
    return { providerRef, redirectUrl: `/pay/${providerRef}` }; // our fake "hosted page"
  }
  async sign(rawBody) { return hmac(this.secret, rawBody); }
  async verifyWebhook(rawBody, signature) { return (await hmac(this.secret, rawBody)) === signature; }
  async refund(providerRef, amountQ) { return { ok: true, refundRef: 'mockrf_' + randomToken(6), amountQ }; }
}
