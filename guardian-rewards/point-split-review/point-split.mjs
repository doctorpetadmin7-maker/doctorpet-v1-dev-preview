// DEV-only quote model. Does not mutate balances, publish ads, or connect a provider.
function wholePoints(value, field) {
  if (typeof value === 'bigint' && value >= 0n) return value;
  if (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0) return BigInt(value);
  throw new TypeError(field + ' must be a non-negative whole safe integer or bigint');
}

export function quotePointSplit({guardianIntendedPool, hospitalBasisPoints, guardianPlannedPoints, tnkVisiblePoints}) {
  if (!Number.isInteger(hospitalBasisPoints) || hospitalBasisPoints < 0 || hospitalBasisPoints > 10000) {
    throw new RangeError('Explicit hospital rate must be 0–10000 basis points');
  }
  const pool = wholePoints(guardianIntendedPool, 'guardianIntendedPool');
  const hospitalPoints = pool * BigInt(hospitalBasisPoints) / 10000n;
  const guardianPoints = pool - hospitalPoints;
  const planned = wholePoints(guardianPlannedPoints, 'guardianPlannedPoints');
  const hasPromise = tnkVisiblePoints !== undefined && tnkVisiblePoints !== null;
  const visible = hasPromise ? wholePoints(tnkVisiblePoints, 'tnkVisiblePoints') : null;
  const status = planned !== guardianPoints ? 'GUARDIAN_PLAN_MISMATCH'
    : (visible === null ? 'TNK_PROMISE_UNVERIFIED'
      : (visible !== planned ? 'TNK_PROMISE_MISMATCH' : 'DEV_QUOTE_READY'));
  return Object.freeze({pool, hospitalBasisPoints, guardianPoints, hospitalPoints, status,
    ready: status === 'DEV_QUOTE_READY', postingEnabled: false, referralPoints: 0n});
}
