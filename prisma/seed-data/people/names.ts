/**
 * Given names and family names for generated demo customers, grouped by the country they live in.
 * Every person in the demo is fictional; any likeness to a real person is a coincidence of common names.
 */
import type { ShippingCountryCode } from "@/config/store";

export type NamePool = { firstNames: readonly string[]; lastNames: readonly string[] };

export const NAMES_BY_COUNTRY: Readonly<Record<ShippingCountryCode, NamePool>> = {
  US: {
    firstNames: [
      "Emma", "Olivia", "Ava", "Sophia", "Harper", "Grace", "Maya", "Elena",
      "James", "Liam", "Noah", "Ethan", "Lucas", "Marcus", "Daniel", "Jordan",
    ],
    lastNames: [
      "Carter", "Brooks", "Reyes", "Nguyen", "Patel", "Sullivan", "Morgan", "Bennett",
      "Coleman", "Hayes", "Kim", "Rivera", "Foster", "Price", "Walsh", "Okafor",
    ],
  },
  CA: {
    firstNames: ["Chloé", "Liam", "Olivia", "Émile", "Charlotte", "Benjamin", "Amelia", "Owen", "Sarah", "Nathan"],
    lastNames: ["Tremblay", "Gagnon", "Roy", "MacDonald", "Wilson", "Fraser", "Bouchard", "Campbell", "Leblanc", "Singh"],
  },
  GB: {
    firstNames: ["Oliver", "George", "Amelia", "Isla", "Harry", "Freya", "Jack", "Poppy", "Thomas", "Imogen"],
    lastNames: ["Hughes", "Clarke", "Evans", "Turner", "Bailey", "Cooper", "Ward", "Wright", "Hall", "Shaw"],
  },
  DE: {
    firstNames: ["Lena", "Jonas", "Leonie", "Felix", "Marie", "Paul", "Hannah", "Lukas", "Clara", "Moritz"],
    lastNames: ["Becker", "Schulz", "Hoffmann", "Wagner", "Krüger", "Neumann", "Braun", "Zimmermann", "Hartmann", "Vogel"],
  },
  FR: {
    firstNames: ["Camille", "Léa", "Hugo", "Louis", "Manon", "Jules", "Chloé", "Arthur", "Inès", "Théo"],
    lastNames: ["Martin", "Bernard", "Dubois", "Moreau", "Laurent", "Lefèvre", "Girard", "Rousseau", "Fontaine", "Mercier"],
  },
  NL: {
    firstNames: ["Sanne", "Daan", "Lotte", "Bram", "Fleur", "Sem", "Julia", "Thijs", "Noor", "Lars"],
    lastNames: ["de Vries", "van Dijk", "Bakker", "Visser", "Smit", "Meijer", "de Boer", "Mulder", "Bos", "Vos"],
  },
  DK: {
    firstNames: ["Freja", "Magnus", "Ida", "Oliver", "Clara", "Emil", "Sofie", "William", "Astrid", "Mads"],
    lastNames: ["Jensen", "Nielsen", "Hansen", "Pedersen", "Andersen", "Christensen", "Larsen", "Sørensen", "Rasmussen", "Kjær"],
  },
  SE: {
    firstNames: ["Elsa", "Hugo", "Alice", "Oscar", "Maja", "Erik", "Wilma", "Axel", "Ebba", "Viktor"],
    lastNames: ["Lindberg", "Johansson", "Karlsson", "Nilsson", "Eriksson", "Larsson", "Olsson", "Persson", "Svensson", "Holm"],
  },
  AU: {
    firstNames: ["Charlotte", "Jack", "Matilda", "Lachlan", "Ruby", "Harrison", "Zoe", "Cooper", "Isabella", "Mitchell"],
    lastNames: ["Taylor", "O'Brien", "Kelly", "Ryan", "Murphy", "Thompson", "Walker", "Young", "King", "Nguyen"],
  },
  JP: {
    firstNames: ["Yuki", "Haruto", "Aoi", "Sota", "Mei", "Ren", "Hina", "Kaito", "Sakura", "Riku"],
    lastNames: ["Sato", "Suzuki", "Takahashi", "Tanaka", "Watanabe", "Ito", "Yamamoto", "Nakamura", "Kobayashi", "Kato"],
  },
  SG: {
    firstNames: ["Wei Ling", "Jun Jie", "Priya", "Arjun", "Hui Min", "Darren", "Nurul", "Ryan", "Mei Xin", "Aiden"],
    lastNames: ["Tan", "Lim", "Lee", "Ng", "Ong", "Wong", "Goh", "Chua", "Rahman", "Nair"],
  },
  VN: {
    firstNames: ["Linh", "Minh", "Anh", "Huy", "Trang", "Duc", "Thao", "Khoa", "Mai", "Long"],
    lastNames: ["Nguyen", "Tran", "Le", "Pham", "Hoang", "Vu", "Dang", "Bui", "Do", "Ngo"],
  },
};

/** Mail domains of generated people. All are under the reserved ".example" top-level domain. */
export const EMAIL_DOMAINS: readonly string[] = [
  "mail.example",
  "post.example",
  "inbox.example",
  "letterbox.example",
  "home.example",
  "studio.example",
];

/** Where generated customers live, as a relative share of the customer base. */
export const CUSTOMER_COUNTRY_WEIGHTS: Readonly<Record<ShippingCountryCode, number>> = {
  US: 30,
  GB: 12,
  DE: 10,
  DK: 8,
  CA: 7,
  NL: 6,
  SE: 6,
  FR: 6,
  AU: 6,
  JP: 4,
  SG: 3,
  VN: 2,
};
