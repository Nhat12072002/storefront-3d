import { Suspense } from "react";

import { contentMetadata } from "@/components/content/content-metadata";
import { PageTransition } from "@/components/motion/page-transition";
import { ContactForm } from "@/components/support/contact/contact-form";
import { ContactFormSkeleton, ContactSheet } from "@/components/support/contact/contact-sheet";
import { contactTopicFromLink, orderNumberFromLink } from "@/components/support/link-params";
import { routes } from "@/config/routes";
import { getCurrentUser } from "@/lib/auth";

export const metadata = contentMetadata({
  title: "Contact",
  description: "Write to the studio about an order, a piece you are considering or a return. Studio hours, the address to write to and the answers most messages ask for.",
  path: routes.contact(),
});

type ContactPageProps = PageProps<"/contact">;

/**
 * The form with what the page already knows: a signed-in customer's name and email, and the topic
 * and order number a link may carry (`?topic=order&order=SOT-7K4P2Q`).
 */
async function PrefilledContactForm({ searchParams }: Pick<ContactPageProps, "searchParams">) {
  const [{ topic, order }, user] = await Promise.all([searchParams, getCurrentUser()]);
  return (
    <ContactForm
      defaults={{
        name: user ? `${user.firstName} ${user.lastName}`.trim() : "",
        email: user?.email ?? "",
        topic: contactTopicFromLink(topic),
        orderNumber: orderNumberFromLink(order),
      }}
    />
  );
}

/** The contact page. The sheet is prerendered; the form waits for the link and the visitor. */
export default function ContactPage({ searchParams }: ContactPageProps) {
  return (
    <PageTransition>
      <ContactSheet
        form={
          <Suspense fallback={<ContactFormSkeleton />}>
            <PrefilledContactForm searchParams={searchParams} />
          </Suspense>
        }
      />
    </PageTransition>
  );
}
