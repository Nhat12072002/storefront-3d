/**
 * States / provinces for countries where the region drives tax and is required at checkout.
 * Codes are the postal abbreviations used by src/config/tax.ts.
 */
export interface Region {
  code: string;
  name: string;
}

function parseRegions(compact: string): Region[] {
  return compact.split("|").map((pair) => {
    const [code, name] = pair.split(":");
    return { code: code ?? "", name: name ?? "" };
  });
}

export const REGIONS_BY_COUNTRY: Record<string, Region[]> = {
  US: parseRegions(
    "AL:Alabama|AK:Alaska|AZ:Arizona|AR:Arkansas|CA:California|CO:Colorado|CT:Connecticut|DE:Delaware|DC:District of Columbia|FL:Florida|GA:Georgia|HI:Hawaii|ID:Idaho|IL:Illinois|IN:Indiana|IA:Iowa|KS:Kansas|KY:Kentucky|LA:Louisiana|ME:Maine|MD:Maryland|MA:Massachusetts|MI:Michigan|MN:Minnesota|MS:Mississippi|MO:Missouri|MT:Montana|NE:Nebraska|NV:Nevada|NH:New Hampshire|NJ:New Jersey|NM:New Mexico|NY:New York|NC:North Carolina|ND:North Dakota|OH:Ohio|OK:Oklahoma|OR:Oregon|PA:Pennsylvania|RI:Rhode Island|SC:South Carolina|SD:South Dakota|TN:Tennessee|TX:Texas|UT:Utah|VT:Vermont|VA:Virginia|WA:Washington|WV:West Virginia|WI:Wisconsin|WY:Wyoming",
  ),
  CA: parseRegions(
    "AB:Alberta|BC:British Columbia|MB:Manitoba|NB:New Brunswick|NL:Newfoundland and Labrador|NS:Nova Scotia|NT:Northwest Territories|NU:Nunavut|ON:Ontario|PE:Prince Edward Island|QC:Quebec|SK:Saskatchewan|YT:Yukon",
  ),
  AU: parseRegions(
    "ACT:Australian Capital Territory|NSW:New South Wales|NT:Northern Territory|QLD:Queensland|SA:South Australia|TAS:Tasmania|VIC:Victoria|WA:Western Australia",
  ),
};

/** True when the country has a fixed region list (the form shows a select and the code is required). */
export function hasRegionList(countryCode: string): boolean {
  return countryCode in REGIONS_BY_COUNTRY;
}

export function isValidRegion(countryCode: string, regionCode: string): boolean {
  return REGIONS_BY_COUNTRY[countryCode]?.some((region) => region.code === regionCode) ?? false;
}
