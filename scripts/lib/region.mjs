// Service areas. Aiken County is home; the others are the larger population
// areas of South Carolina and north Georgia. Outreach wording, search
// locations and the contacts workbook's sheet follow the business's town.
//
// Each region: id, its sheet name, state, towns (as they appear in addresses;
// the first is the main one, used for search location), and draft wording.
export const LOWCOUNTRY_TOWNS = [
  'Summerville', 'Ladson', 'Ridgeville', 'Goose Creek', 'Moncks Corner', 'Hanahan', 'St. George', 'Saint George',
  'North Charleston', 'Charleston', 'Mount Pleasant', 'Mt Pleasant', 'Mt. Pleasant', 'James Island', 'Johns Island',
  'Wadmalaw Island', 'Folly Beach', "Sullivan's Island", 'Isle of Palms', 'Daniel Island', 'Ravenel', 'Hollywood',
  'Awendaw', 'McClellanville', 'Walterboro', 'Harleyville', 'Lincolnville', 'Jedburg', 'Huger', 'Wando', 'Kiawah Island',
  'Seabrook Island', 'Meggett',
];

export const REGIONS = [
  {
    id: 'lowcountry', sheet: 'Lowcountry', state: 'SC', towns: LOWCOUNTRY_TOWNS,
    serve: 'around Summerville and Charleston', from: 'based in Aiken and working across the Lowcountry', area: 'the Lowcountry',
  },
  {
    id: 'midlands', sheet: 'Midlands', state: 'SC',
    towns: ['Columbia', 'West Columbia', 'Cayce', 'Lexington', 'Irmo', 'Chapin', 'Blythewood', 'Elgin', 'Lugoff', 'Camden',
      'Hopkins', 'Gaston', 'Swansea', 'Pelion', 'Gilbert', 'Batesburg-Leesville', 'Leesville', 'Newberry', 'Prosperity',
      'Winnsboro', 'Ridgeway', 'Sumter', 'Orangeburg'],
    serve: 'around Columbia and the Midlands', from: 'based in Aiken and working across the Midlands', area: 'the Midlands',
  },
  {
    id: 'upstate', sheet: 'Upstate', state: 'SC',
    towns: ['Greenville', 'Greer', 'Taylors', 'Travelers Rest', 'Simpsonville', 'Mauldin', 'Fountain Inn', 'Easley',
      'Piedmont', 'Powdersville', 'Pickens', 'Spartanburg', 'Boiling Springs', 'Duncan', 'Inman', 'Lyman', 'Moore',
      'Roebuck', 'Gaffney', 'Anderson', 'Clemson', 'Central', 'Seneca', 'Pendleton', 'Williamston', 'Belton',
      'Greenwood', 'Laurens', 'Clinton', 'Walhalla', 'Westminster', 'Union', 'Abbeville', 'Honea Path'],
    serve: 'around Greenville, Spartanburg and the Upstate', from: 'based in Aiken and working across the Upstate', area: 'the Upstate',
  },
  {
    id: 'york', sheet: 'Rock Hill & Fort Mill', state: 'SC',
    towns: ['Rock Hill', 'Fort Mill', 'Tega Cay', 'York', 'Clover', 'Lake Wylie', 'Indian Land', 'Lancaster', 'Chester'],
    serve: 'around Rock Hill and Fort Mill', from: 'based in Aiken and working across York County', area: 'York County',
  },
  {
    id: 'grandstrand', sheet: 'Grand Strand & Pee Dee', state: 'SC',
    towns: ['Myrtle Beach', 'North Myrtle Beach', 'Surfside Beach', 'Garden City', 'Murrells Inlet', 'Little River',
      'Conway', 'Loris', 'Longs', 'Aynor', 'Pawleys Island', 'Georgetown', 'Florence', 'Darlington', 'Hartsville',
      'Marion', 'Dillon', 'Lake City', 'Bennettsville', 'Cheraw', 'Mullins'],
    serve: 'around Myrtle Beach, Florence and the Pee Dee', from: 'based in Aiken and working across the Grand Strand and Pee Dee', area: 'the Grand Strand and Pee Dee',
  },
  {
    id: 'beaufort', sheet: 'Hilton Head & Beaufort', state: 'SC',
    towns: ['Hilton Head Island', 'Hilton Head', 'Bluffton', 'Okatie', 'Beaufort', 'Port Royal', "Lady's Island",
      'Saint Helena Island', 'St. Helena Island', 'Hardeeville', 'Ridgeland'],
    serve: 'around Hilton Head, Bluffton and Beaufort', from: 'based in Aiken and working across the Lowcountry', area: 'Beaufort County',
  },
  {
    id: 'augusta', sheet: 'Augusta GA', state: 'GA',
    towns: ['Augusta', 'Evans', 'Martinez', 'Grovetown', 'Hephzibah', 'Appling', 'Harlem', 'Thomson', 'Fort Gordon', 'Fort Eisenhower'],
    serve: 'around Augusta and Columbia County', from: 'just across the river in Aiken', area: 'the Augusta area',
  },
  {
    id: 'northga', sheet: 'North Georgia', state: 'GA',
    towns: ['Athens', 'Watkinsville', 'Bogart', 'Winder', 'Commerce', 'Jefferson', 'Gainesville', 'Oakwood', 'Flowery Branch',
      'Braselton', 'Buford', 'Cumming', 'Dawsonville', 'Dahlonega', 'Cleveland', 'Helen', 'Clarkesville', 'Cornelia',
      'Toccoa', 'Hartwell', 'Elberton', 'Canton', 'Woodstock', 'Ball Ground', 'Jasper', 'Ellijay', 'Blue Ridge',
      'Cartersville', 'Adairsville', 'Calhoun', 'Rome', 'Dalton', 'Chatsworth', 'Ringgold', 'Fort Oglethorpe',
      'Alpharetta', 'Milton', 'Roswell', 'Marietta', 'Kennesaw', 'Acworth', 'Blairsville', 'Hiawassee',
      'LaFayette', 'Cedartown', 'Demorest', 'Lavonia', 'Royston'],
    serve: 'across north Georgia', from: 'based in Aiken, SC and working across north Georgia', area: 'north Georgia',
  },
];

const strip = (town = '') => String(town).replace(/,\s*(S\.?C\.?|G\.?A\.?|South Carolina|Georgia)\b.*$/i, '').toLowerCase().trim();
const BY_TOWN = new Map(REGIONS.flatMap((r) => r.towns.map((t) => [t.toLowerCase(), r])));

/** The region a town belongs to, or null for Aiken County (home) and anything unknown. */
export const regionOf = (town = '') => BY_TOWN.get(strip(town)) || null;
/** 'aiken' for home, else the region id. */
export const regionId = (town = '') => regionOf(town)?.id || 'aiken';
// Accepts a bare town ("Summerville") or a concept's "Summerville, SC".
export const isLowcountry = (town = '') => regionOf(town)?.id === 'lowcountry';

/** Wording for drafts, by where the business is. The studio itself is in Aiken. */
export function regionWords(town = '') {
  const r = regionOf(town);
  if (!r) return { serve: 'around Aiken', from: 'here in Aiken', area: 'the Aiken area', searchFrom: 'Aiken' };
  const name = String(town).replace(/,\s*(S\.?C\.?|G\.?A\.?)\b.*$/i, '').trim();
  return { serve: r.serve, from: r.from, area: r.area, searchFrom: name || r.towns[0] };
}
