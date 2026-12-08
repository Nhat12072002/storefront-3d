import { ArrowRight, Heart, Search, ShoppingBag, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { ICON_PROPS } from "@/components/ui/icon";
import { IconButton } from "@/components/ui/icon-button";
import { Container, Section } from "@/components/ui/layout";
import { TextLink } from "@/components/ui/text-link";
import { routes } from "@/config/routes";
import { POLICIES } from "@/config/store";

import { LoadingButtonDemo } from "./loading-button-demo";
import { SectionHeader } from "./section-header";
import { SpecimenRow } from "./specimen-row";

const ARROW = <ArrowRight {...ICON_PROPS} className="size-4" />;

export function ActionsSection() {
  return (
    <Section id="actions" aria-labelledby="actions-title">
      <Container>
        <SectionHeader
          index={5}
          label="Actions"
          headingId="actions-title"
          title="One primary action per view."
          intro="Primary carries the blueprint and drifts toward the pointer. Secondary is an ink outline that fills on hover. Every target is at least 44 px."
        />
        <SpecimenRow label="Variants">
          <Button iconEnd={ARROW}>Add to cart</Button>
          <Button variant="secondary">Compare models</Button>
          <Button variant="ghost">Clear filters</Button>
          <Button variant="link">Read the review</Button>
        </SpecimenRow>
        <SpecimenRow label="Sizes · sm md lg">
          <Button size="sm">Apply</Button>
          <Button size="md">Save address</Button>
          <Button size="lg" iconEnd={ARROW}>
            Go to checkout
          </Button>
        </SpecimenRow>
        <SpecimenRow label="States">
          <LoadingButtonDemo />
          <Button isLoading>Placing order</Button>
          <Button disabled>Sold out</Button>
          <Button variant="secondary" disabled>
            Notify me
          </Button>
        </SpecimenRow>
        <SpecimenRow label="Icon buttons">
          <IconButton label="Search" icon={<Search {...ICON_PROPS} className="size-5" />} />
          <IconButton label="Save to wishlist" variant="outline" icon={<Heart {...ICON_PROPS} className="size-5" />} />
          <IconButton
            label="Open cart"
            variant="solid"
            shape="circle"
            icon={<ShoppingBag {...ICON_PROPS} className="size-5" />}
          />
          <IconButton
            label="Next picture"
            variant="accent"
            size="lg"
            shape="circle"
            icon={<ArrowRight {...ICON_PROPS} className="size-5" />}
          />
          <IconButton label="Close" variant="outline" size="lg" icon={<X {...ICON_PROPS} className="size-5" />} />
        </SpecimenRow>
        <SpecimenRow label="Links">
          <p className="max-w-[52ch] text-body">
            Returns are free within {POLICIES.returnWindowDays} days of delivery. Read the{" "}
            <TextLink href={routes.policy("returns")}>returns policy</TextLink> before you send a parcel back.
          </p>
          <TextLink href={routes.shop()} variant="standalone">
            View all products
          </TextLink>
          <TextLink href={routes.faq()} variant="quiet">
            Questions and answers
          </TextLink>
          <TextLink href="https://www.w3.org/WAI/standards-guidelines/wcag/" variant="inline" isExternal>
            WCAG 2.2
          </TextLink>
        </SpecimenRow>
      </Container>
    </Section>
  );
}
