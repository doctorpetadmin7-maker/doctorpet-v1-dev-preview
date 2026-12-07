// DEV measurement only. Do not mount this handler as a public endpoint.
// Receipts are unverified vendor-input evidence, never wallet ledger events.
const FIELDS = ['sid', 'ud', 'p', 'r', 'ai'];
const participant = /^ap_[0-9a-f]{32}$/;
const identifier = /^[A-Za-z0-9_.:-]{1,96}$/;
const amount = /^(0|[1-9][0-9]{0,14})$/;

const result = (status, outcome) => Object.freeze({ status, outcome });

export function createAppangDevReceiptHandler({ mode, store, isApprovedParticipant } = {}) {
  // store.insertOnce(receipt) must be atomic and durable, scoped to the DEV NAS
  // placement, with a unique constraint on sequenceId. Returns inserted/duplicate.
  if (mode !== 'dev-measurement' || typeof store?.insertOnce !== 'function' ||
      typeof isApprovedParticipant !== 'function') {
    throw new Error('APPANG_DEV_RECEIPT_CONFIG_REQUIRED');
  }

  return async function receive(query) {
    // The route (not provided) should strip logging, cap request size and pass
    // only the configured query fields; never keep the original URL/query.
    if (!(query instanceof URLSearchParams)) return result(400, 'invalid');
    const keys = Array.from(query.keys());
    if (keys.length !== FIELDS.length || FIELDS.some(key => query.getAll(key).length !== 1)) {
      return result(400, 'invalid');
    }
    const [sequenceId, participantId, price, reward, adId] = FIELDS.map(key => query.get(key));
    if (!identifier.test(sequenceId) || !participant.test(participantId) ||
        !amount.test(price) || !amount.test(reward) || !identifier.test(adId)) {
      return result(400, 'invalid');
    }
    try {
      if (await isApprovedParticipant(participantId) !== true) {
        return result(403, 'participant-not-approved');
      }
      const state = await store.insertOnce(Object.freeze({
        sequenceId, participantId, adId,
        publisherPrice: Number(price), userReward: Number(reward),
        verification: 'unverified', mode: 'dev-measurement',
      }));
      if (state === 'inserted') return result(200, 'recorded');
      if (state === 'duplicate') return result(200, 'duplicate');
      return result(503, 'storage-unavailable');
    } catch {
      return result(503, 'storage-unavailable');
    }
  };
}
