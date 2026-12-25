// The Christmas Special: half-price Launch package, booked by January 1, 2027.
// Everything tied to it disappears once this moment passes.
export const XMAS_END = '2027-01-02T00:00:00-05:00';
export const xmasLive = () => Date.now() < Date.parse(XMAS_END);
export const XMAS = { regular: 1497, down: 375, final: 375 };
export const xmasOff = Math.round((1 - (XMAS.down + XMAS.final) / XMAS.regular) * 100);
