import { Container, Section } from "@/components/ui/layout";

import { FormsDemo } from "./forms-demo";
import { SectionHeader } from "./section-header";

export function FormsSection() {
  return (
    <Section ground="surface" aria-labelledby="forms-title">
      <Container>
        <SectionHeader
          index={6}
          label="Forms"
          headingId="forms-title"
          title="Labels above, errors below, nothing hidden."
          intro="Fields take the stone ground on a surface section and the surface on stone. Errors stay under their field in words that say how to fix them."
        />
        <FormsDemo />
      </Container>
    </Section>
  );
}
