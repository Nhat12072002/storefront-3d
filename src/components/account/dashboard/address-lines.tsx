import { countryName } from "@/components/checkout/form-values";
import { hasRegionList } from "@/config/regions";
import { cn } from "@/lib/utils";
import type { AddressDTO } from "@/types/account";

/**
 * The postal lines of a saved address, written the way the country does: the US, Canada and
 * Australia put city, state and postal code on one line ("Portland, OR 97205"); elsewhere the
 * postal code leads ("1650 Copenhagen") and a free-text region follows. Matches the order pages.
 */
export function addressLines(address: AddressDTO): string[] {
  const hasRegionCode = hasRegionList(address.country);
  const locality = hasRegionCode
    ? [[address.city, address.region].filter(Boolean).join(", "), address.postalCode].filter(Boolean).join(" ")
    : [address.postalCode, address.city].filter(Boolean).join(" ");
  return [
    `${address.firstName} ${address.lastName}`,
    address.company,
    address.line1,
    address.line2,
    locality,
    hasRegionCode ? null : address.region,
    countryName(address.country),
  ].filter((line): line is string => Boolean(line));
}

export interface AddressLinesProps {
  address: AddressDTO;
  /** Show the phone number under the address. */
  hasPhone?: boolean;
  className?: string;
}

/** A saved address as an <address> block: the name in ink, the rest muted, the phone in figures. */
export function AddressLines({ address, hasPhone = false, className }: AddressLinesProps) {
  const [name, ...rest] = addressLines(address);
  return (
    <address className={cn("flex flex-col text-body not-italic", className)}>
      <span className="text-fg">{name}</span>
      {rest.map((line, index) => (
        <span key={`${line}-${index}`} className="text-fg-muted">
          {line}
        </span>
      ))}
      {hasPhone && address.phone ? <span className="mt-2 type-figure text-small text-fg-muted">{address.phone}</span> : null}
    </address>
  );
}
