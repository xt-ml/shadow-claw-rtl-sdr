/**
 * @fileoverview Pure-JS RDS station state parser, BER tracker, and exporter.
 * Hardware/demodulator integration in `rds-panel.js` remains gated behind
 * `ENABLE_RDS_ADSB_DECODERS = false` until live group decoding is wired.
 */

export function createRdsStation() {
  return Object.freeze({
    pi: null,
    ps: "",
    rt: "",
    pty: null,
    ta: null,
    tp: null,
    blocksTotal: 0,
    blocksFailed: 0,
    ber: 0,
  });
}

/**
 * Apply an RDS group record to an immutable station state, tracking BER and
 * tolerating malformed/null groups.
 *
 * @param {ReturnType<typeof createRdsStation>} station
 * @param {Record<string, any> | null | undefined} group
 */
export function parseRdsGroup(station, group) {
  const base = station || createRdsStation();
  const blocksTotal = (Number(base.blocksTotal) || 0) + 1;
  const malformed =
    !group || typeof group !== "object" || Boolean(group.crcError);
  const blocksFailed = (Number(base.blocksFailed) || 0) + (malformed ? 1 : 0);
  const ber = blocksTotal > 0 ? blocksFailed / blocksTotal : 0;

  if (malformed) {
    return Object.freeze({
      ...base,
      blocksTotal,
      blocksFailed,
      ber,
    });
  }

  return Object.freeze({
    pi: group.pi ?? base.pi,
    ps: group.ps !== undefined ? String(group.ps).trim() : base.ps,
    rt: group.rt !== undefined ? String(group.rt) : base.rt,
    pty: group.pty ?? base.pty,
    ta: group.ta ?? base.ta,
    tp: group.tp ?? base.tp,
    blocksTotal,
    blocksFailed,
    ber,
  });
}

/**
 * Serialize RDS station state to formatted JSON for export/copy actions.
 * @param {ReturnType<typeof createRdsStation>} station
 * @returns {string}
 */
export function formatRdsExport(station) {
  return JSON.stringify(station || createRdsStation(), null, 2);
}
