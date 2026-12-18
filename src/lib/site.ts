// Studio details shown on the portfolio index and in the "concept" bar on
// every demo. Edit these in one place.
export const site = {
  /** Studio / brand name shown across the portfolio. */
  name: 'Aiken Web Refresh',
  tagline: 'Modern websites for the family businesses of Aiken County, the Lowcountry, the Midlands, the Upstate, York County, the Grand Strand, Hilton Head, Beaufort, Augusta and north Georgia.',
  /** Where a business owner should reach you. Leave empty to hide the link. */
  contactEmail: 'jason@pharrgo.com',
  contactPhone: '(662) 688-7396',
  /** A second number, shown as "Office" beside the main one. Leave empty to hide it. */
  officePhone: '(662) 688-6973',
  /** First name used to sign the outreach drafts (not shown on the site). */
  contactName: 'Jason',
  /**
   * Postal address printed at the foot of every outreach email (not shown on the site).
   * US law (CAN-SPAM) requires one in sales email: a PO box or a private mailbox is fine.
   * This repository is public, so a home address belongs in the gitignored .mailing-address file
   * (or the MAILING_ADDRESS environment variable) instead, which the drafts use first.
   * With neither set and this empty, the drafts keep a [YOUR MAILING ADDRESS] placeholder.
   */
  mailingAddress: '',
  /** The area the studio serves, for the home page's business markup. */
  areaServed: ['Aiken', 'North Augusta', 'Aiken County, South Carolina', 'Summerville', 'Charleston', 'Dorchester County, South Carolina', 'Charleston County, South Carolina', 'Berkeley County, South Carolina', 'Columbia', 'Lexington County, South Carolina', 'Richland County, South Carolina', 'Kershaw County, South Carolina', 'Newberry County, South Carolina', 'Greenville', 'Spartanburg', 'Greenville County, South Carolina', 'Spartanburg County, South Carolina', 'Anderson County, South Carolina', 'Pickens County, South Carolina', 'Rock Hill', 'Fort Mill', 'York County, South Carolina', 'Lancaster County, South Carolina', 'Myrtle Beach', 'Conway', 'Georgetown', 'Horry County, South Carolina', 'Georgetown County, South Carolina', 'Hilton Head Island', 'Bluffton', 'Beaufort', 'Beaufort County, South Carolina', 'Jasper County, South Carolina', 'Augusta, Georgia', 'Evans, Georgia', 'Columbia County, Georgia', 'Gainesville, Georgia', 'Dahlonega, Georgia', 'Athens, Georgia', 'Canton, Georgia', 'North Georgia'],
  /** Public URL once deployed (used for canonical links). */
  url: 'https://pharrgo.com',
  /**
   * Keep search engines away from the portfolio index until you are ready.
   * Demo pages are always noindex regardless of this flag, so a concept can
   * never compete with a business's real website in search results.
   */
  indexable: false,
};

