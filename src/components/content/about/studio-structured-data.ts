import { routes } from "@/config/routes";
import { SITE_URL, STORE } from "@/config/store";

/** schema.org AboutPage for the studio page, naming the store as the organisation it is about. */
export function studioPageJsonLd(): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "AboutPage",
    name: `About ${STORE.name}`,
    url: `${SITE_URL}${routes.about()}`,
    mainEntity: {
      "@type": "Organization",
      name: STORE.name,
      legalName: STORE.legalName,
      url: SITE_URL,
      email: STORE.supportEmail,
      description: STORE.description,
      address: { "@type": "PostalAddress", addressLocality: STORE.studio.city },
    },
  };
}
