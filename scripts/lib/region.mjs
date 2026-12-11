// Two service areas: Aiken County (home) and the Lowcountry around Summerville
// and Charleston. Outreach wording and search locations follow the business's town.
export const LOWCOUNTRY_TOWNS = [
  'Summerville', 'Ladson', 'Ridgeville', 'Goose Creek', 'Moncks Corner', 'Hanahan', 'St. George', 'Saint George',
  'North Charleston', 'Charleston', 'Mount Pleasant', 'Mt Pleasant', 'Mt. Pleasant', 'James Island', 'Johns Island',
  'Wadmalaw Island', 'Folly Beach', "Sullivan's Island", 'Isle of Palms', 'Daniel Island', 'Ravenel', 'Hollywood',
  'Awendaw', 'McClellanville', 'Walterboro', 'Harleyville', 'Lincolnville', 'Jedburg', 'Huger', 'Wando', 'Kiawah Island',
  'Seabrook Island', 'Meggett',
];

const LOW = new Set(LOWCOUNTRY_TOWNS.map((t) => t.toLowerCase()));
// Accepts a bare town ("Summerville") or a concept's "Summerville, SC".
export const isLowcountry = (town = '') => LOW.has(String(town).replace(/,\s*S\.?C\.?\b.*$/i, '').toLowerCase().trim());

/** Wording for drafts, by where the business is. The studio itself is in Aiken. */
export function regionWords(town = '') {
  if (isLowcountry(town)) {
    return {
      serve: 'around Summerville and Charleston', // "I build websites for small businesses ___"
      from: 'based in Aiken and working across the Lowcountry', // "a web designer ___"
      area: 'the Lowcountry',
      searchFrom: String(town).replace(/,\s*S\.?C\.?\b.*$/i, '').trim() || 'Summerville',
    };
  }
  return { serve: 'around Aiken', from: 'here in Aiken', area: 'the Aiken area', searchFrom: 'Aiken' };
}
