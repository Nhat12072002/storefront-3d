/**
 * Estimated tax rates — DEMO VALUES.
 *
 * These are approximate base rates (state-level sales tax without local add-ons, national VAT/GST)
 * so the cart can show a realistic "Estimated tax" line. They are not tax advice and must be replaced
 * by a tax engine (e.g. Stripe Tax) before real trading: implement `TaxProvider` in src/server/tax.
 *
 * Rules applied by the default provider:
 *   tax = round((subtotal − discounts) × rate); shipping is not taxed; prices are tax-exclusive.
 * Rates are fractions of 1. `regions` overrides `rate` for a state/province code.
 */
export interface CountryTaxRule {
  /** Label shown next to the amount, e.g. "VAT". */
  label: string;
  rate: number;
  regions?: Record<string, number>;
}

export const TAX_RULES: Record<string, CountryTaxRule> = {
  US: {
    label: "Sales tax",
    rate: 0,
    regions: {
      AL: 0.04, AK: 0, AZ: 0.056, AR: 0.065, CA: 0.0725, CO: 0.029, CT: 0.0635, DE: 0, DC: 0.06, FL: 0.06,
      GA: 0.04, HI: 0.04, ID: 0.06, IL: 0.0625, IN: 0.07, IA: 0.06, KS: 0.065, KY: 0.06, LA: 0.05, ME: 0.055,
      MD: 0.06, MA: 0.0625, MI: 0.06, MN: 0.06875, MS: 0.07, MO: 0.04225, MT: 0, NE: 0.055, NV: 0.0685, NH: 0,
      NJ: 0.06625, NM: 0.04875, NY: 0.04, NC: 0.0475, ND: 0.05, OH: 0.0575, OK: 0.045, OR: 0, PA: 0.06, RI: 0.07,
      SC: 0.06, SD: 0.042, TN: 0.07, TX: 0.0625, UT: 0.061, VT: 0.06, VA: 0.053, WA: 0.065, WV: 0.06, WI: 0.05,
      WY: 0.04,
    },
  },
  CA: {
    label: "GST/HST",
    rate: 0.05,
    regions: {
      AB: 0.05, BC: 0.12, MB: 0.12, NB: 0.15, NL: 0.15, NS: 0.14, NT: 0.05, NU: 0.05, ON: 0.13, PE: 0.15,
      QC: 0.14975, SK: 0.11, YT: 0.05,
    },
  },
  GB: { label: "VAT", rate: 0.2 },
  DE: { label: "VAT", rate: 0.19 },
  FR: { label: "VAT", rate: 0.2 },
  NL: { label: "VAT", rate: 0.21 },
  DK: { label: "VAT", rate: 0.25 },
  SE: { label: "VAT", rate: 0.25 },
  AU: { label: "GST", rate: 0.1 },
  JP: { label: "Consumption tax", rate: 0.1 },
  SG: { label: "GST", rate: 0.09 },
  VN: { label: "VAT", rate: 0.1 },
};

/** Rate for a destination; 0 when the country is unknown. */
export function getTaxRate(countryCode: string, regionCode?: string | null): number {
  const rule = TAX_RULES[countryCode];
  if (!rule) return 0;
  if (regionCode && rule.regions && regionCode in rule.regions) return rule.regions[regionCode] ?? rule.rate;
  return rule.rate;
}

export function getTaxLabel(countryCode: string): string {
  return TAX_RULES[countryCode]?.label ?? "Tax";
}
