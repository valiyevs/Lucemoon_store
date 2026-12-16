import { hmac, randomToken } from './crypto.js';
/**
 * PaymentProvider interface (a real Azerbaijani acquirer/aggregator plugs in here later):
 *   createPayment({paymentId, amountQ, description}) -> {providerRef, redirectUrl}
 *   verifyWebhook(rawBody, signature) -> boolean
 *   refund(providerRef, amountQ) -> {ok}
 * Card data never touches the platform: the buyer pays on the provider's hosted page.
 */
export class MockPaymentProvider {
  constructor(secret = 'mock-webhook-secret') { this.name = 'mock'; this.secret = secret; }
  async createPayment({ paymentId }) {
    const providerRef = 'mock_' + randomToken(8);
    return { providerRef, redirectUrl: `/pay/${paymentId}` }; // our fake "hosted page"
  }
  async sign(rawBody) { return hmac(this.secret, rawBody); }
  async verifyWebhook(rawBody, signature) { return (await hmac(this.secret, rawBody)) === signature; }
  async refund(providerRef, amountQ) { return { ok: true, refundRef: 'mockrf_' + randomToken(6), amountQ }; }
}
