/**
 * The permission catalogue: every key a staff role can hold, what it lets the holder do, and how keys
 * imply each other. Keys are code and roles are data: a role stores a set of these keys, and this
 * file decides what each one means. Pure, so the server, the role editor and the tests agree.
 *
 * Every comparison works on closed sets (closePermissions): a key always comes with the keys it
 * implies, so "can edit products" can never exist without "can see products".
 */

/** The areas, in the order the role matrix numbers them (01 Reports … 14 Audit log). */
export const PERMISSION_AREAS = [
  "reports",
  "orders",
  "products",
  "categories",
  "coupons",
  "customers",
  "reviews",
  "messages",
  "newsletter",
  "appearance",
  "seasons",
  "users",
  "roles",
  "audit",
] as const;
export type PermissionArea = (typeof PERMISSION_AREAS)[number];

export const AREA_LABELS: Readonly<Record<PermissionArea, string>> = {
  reports: "Reports",
  orders: "Orders",
  products: "Products",
  categories: "Categories",
  coupons: "Coupons",
  customers: "Customers",
  reviews: "Reviews",
  messages: "Messages",
  newsletter: "Newsletter",
  appearance: "Appearance",
  seasons: "Seasons",
  users: "Users",
  roles: "Roles",
  audit: "Audit log",
};

/**
 * What a key puts at stake, shown as small labels in the matrix. The role-save review lists money and
 * access additions first, and no preset below Admin holds an access key.
 */
export const SENSITIVITIES = ["money", "personal", "storefront", "access", "bulk"] as const;
export type Sensitivity = (typeof SENSITIVITIES)[number];

export interface PermissionInfo {
  area: PermissionArea;
  /** Title case, for checkboxes and notes: "Someone with 'Change prices' can edit them." */
  label: string;
  /** Completes "Your role, Catalog editor, can't …". */
  phrase: string;
  /** The one-line meaning under the checkbox. */
  description: string;
  sensitivity: readonly Sensitivity[];
}

export const PERMISSIONS = {
  "reports.view": {
    area: "reports", label: "See sales reports", phrase: "see sales reports", sensitivity: ["money"],
    description: "Sales figures, daily revenue, best sellers and new-customer counts.",
  },
  "orders.view": {
    area: "orders", label: "See orders", phrase: "see orders", sensitivity: ["personal"],
    description: "The order list and sheets: name, email, phone, address, items, totals and history.",
  },
  "orders.fulfil": {
    area: "orders", label: "Fulfil orders", phrase: "move orders through fulfilment", sensitivity: ["storefront"],
    description: "Pack, ship with carrier and tracking, and record transit, delivery and returns.",
  },
  "orders.note": {
    area: "orders", label: "Add order notes", phrase: "add notes to orders", sensitivity: [],
    description: "Internal notes on an order, never shown to the customer.",
  },
  "orders.mark_paid": {
    area: "orders", label: "Mark orders paid", phrase: "mark orders paid", sensitivity: ["money"],
    description: "Record a payment taken outside card checkout.",
  },
  "orders.cancel": {
    area: "orders", label: "Cancel orders", phrase: "cancel orders", sensitivity: ["money"],
    description: "Cancel an order. A captured payment also needs Refund orders.",
  },
  "orders.refund": {
    area: "orders", label: "Refund orders", phrase: "refund orders", sensitivity: ["money"],
    description: "Give the money of a paid order back.",
  },
  "products.view": {
    area: "products", label: "See products", phrase: "see products", sensitivity: [],
    description: "The product list and sheets, prices and stock included.",
  },
  "products.create": {
    area: "products", label: "Create products", phrase: "create products", sensitivity: ["storefront", "money"],
    description: "New products. Includes editing details, prices and stock.",
  },
  "products.edit": {
    area: "products", label: "Edit product details", phrase: "edit product details", sensitivity: ["storefront"],
    description: "Names, copy, specs, categories, collections, SEO, the 3D model, SKUs and new variants.",
  },
  "products.price": {
    area: "products", label: "Change prices", phrase: "change prices", sensitivity: ["money", "storefront"],
    description: "Base, compare-at and variant prices.",
  },
  "products.stock": {
    area: "products", label: "Change stock", phrase: "change stock counts", sensitivity: ["storefront"],
    description: "Units on the shelf for each variant.",
  },
  "products.publish": {
    area: "products", label: "Publish products", phrase: "publish or unpublish products", sensitivity: ["storefront"],
    description: "Move a product between draft and active.",
  },
  "products.archive": {
    area: "products", label: "Archive products", phrase: "archive products", sensitivity: ["storefront"],
    description: "Archive a product, or bring it back from the archive.",
  },
  "products.pictures": {
    area: "products", label: "Update product pictures", phrase: "update product pictures", sensitivity: ["storefront"],
    description: "Render and save the pictures of a product.",
  },
  "categories.view": {
    area: "categories", label: "See categories", phrase: "see categories", sensitivity: [],
    description: "The category tree.",
  },
  "categories.manage": {
    area: "categories", label: "Manage categories", phrase: "change categories", sensitivity: ["storefront"],
    description: "Create, rename, move and delete categories.",
  },
  "coupons.view": {
    area: "coupons", label: "See coupons", phrase: "see coupons", sensitivity: ["money"],
    description: "Coupons and how often they were used.",
  },
  "coupons.manage": {
    area: "coupons", label: "Manage coupons", phrase: "change coupons", sensitivity: ["money"],
    description: "Create, edit, disable and delete coupons.",
  },
  "customers.view": {
    area: "customers", label: "See customers", phrase: "open customer accounts", sensitivity: ["personal"],
    description: "Customer profiles, addresses, orders and sessions. Staff accounts are not listed.",
  },
  "customers.manage": {
    area: "customers", label: "Sign customers out", phrase: "sign customers out", sensitivity: ["personal"],
    description: "End every session of a customer. Nothing else: account control lives in Users.",
  },
  "reviews.view": {
    area: "reviews", label: "See reviews", phrase: "see reviews", sensitivity: [],
    description: "Every review, whatever its status.",
  },
  "reviews.moderate": {
    area: "reviews", label: "Moderate reviews", phrase: "moderate reviews", sensitivity: ["storefront"],
    description: "Approve, reject and hide reviews.",
  },
  "messages.view": {
    area: "messages", label: "Read messages", phrase: "read messages", sensitivity: ["personal"],
    description: "Messages sent through the contact form.",
  },
  "messages.manage": {
    area: "messages", label: "Handle messages", phrase: "change the status of messages", sensitivity: ["personal"],
    description: "Change a message's status. Opening a new message marks it read only for holders.",
  },
  "newsletter.view": {
    area: "newsletter", label: "See subscribers", phrase: "see newsletter subscribers", sensitivity: ["personal"],
    description: "The newsletter subscribers and their figures.",
  },
  "newsletter.manage": {
    area: "newsletter", label: "Remove subscribers", phrase: "remove newsletter subscribers", sensitivity: ["personal"],
    description: "Take a subscriber off the list.",
  },
  "newsletter.export": {
    area: "newsletter", label: "Export subscribers", phrase: "export newsletter subscribers",
    sensitivity: ["personal", "bulk"],
    description: "Download the subscriber list as a CSV file. Every export is recorded.",
  },
  "appearance.view": {
    area: "appearance", label: "See the appearance", phrase: "open the appearance editor", sensitivity: [],
    description: "The appearance editor, read-only.",
  },
  "appearance.edit": {
    area: "appearance", label: "Edit the appearance", phrase: "change the appearance", sensitivity: ["storefront"],
    description: "Save, restore and preview the shop's appearance.",
  },
  "seasons.view": {
    area: "seasons", label: "See seasons", phrase: "open the seasons editor", sensitivity: [],
    description: "The seasons editor, read-only.",
  },
  "seasons.edit": {
    area: "seasons", label: "Edit seasons", phrase: "change the seasons", sensitivity: ["storefront"],
    description: "Save the seasonal calendar.",
  },
  "users.view": {
    area: "users", label: "See accounts", phrase: "see accounts", sensitivity: ["personal", "access"],
    description: "Every account, customers and staff: status, role and last sign-in.",
  },
  "users.create": {
    area: "users", label: "Create accounts", phrase: "create accounts", sensitivity: ["access"],
    description: "New accounts. A staff account also needs Assign staff roles.",
  },
  "users.assign_role": {
    area: "users", label: "Assign staff roles", phrase: "give or change staff roles", sensitivity: ["access"],
    description: "Give, change or remove a staff role below your own.",
  },
  "users.disable": {
    area: "users", label: "Disable accounts", phrase: "disable or enable accounts", sensitivity: ["access"],
    description: "Stop and allow sign-in. Disabling ends every session at once.",
  },
  "users.reset_password": {
    area: "users", label: "Reset passwords", phrase: "reset passwords", sensitivity: ["access"],
    description: "Set a new password for an account. The holder must change it.",
  },
  "users.sign_out": {
    area: "users", label: "Sign accounts out", phrase: "sign accounts out everywhere", sensitivity: ["access"],
    description: "End every session of an account.",
  },
  "users.delete": {
    area: "users", label: "Delete accounts", phrase: "delete accounts", sensitivity: ["access", "personal"],
    description: "Delete an account that holds no staff role. Orders and reviews are kept.",
  },
  "roles.view": {
    area: "roles", label: "See roles", phrase: "see roles", sensitivity: ["access"],
    description: "Every role and its permissions.",
  },
  "roles.manage": {
    area: "roles", label: "Manage roles", phrase: "create or change roles", sensitivity: ["access"],
    description: "Create, duplicate, edit and delete roles below your own.",
  },
  "audit.view": {
    area: "audit", label: "Read the audit log", phrase: "read the audit log", sensitivity: ["access", "personal"],
    description: "Every change to accounts, roles and passwords, and every export.",
  },
} as const satisfies Record<string, PermissionInfo>;

export type Permission = keyof typeof PERMISSIONS;

/** The Owner role's fixed id. It stores no keys and holds every key in code, now and later. */
export const OWNER_ROLE_ID = "role-owner";

/** Code-unit order, so the stored JSON reads the same on every machine and in the migration SQL. */
function byKey(a: string, b: string): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

/** Every key, sorted as closePermissions sorts. */
export const ALL_PERMISSIONS: readonly Permission[] = (Object.keys(PERMISSIONS) as Permission[]).sort(byKey);

/** Each area's keys in catalogue order: the view key first, as the matrix lists them. */
export const AREA_PERMISSIONS = Object.fromEntries(
  PERMISSION_AREAS.map((area): [PermissionArea, readonly Permission[]] => [
    area,
    (Object.keys(PERMISSIONS) as Permission[]).filter((key) => PERMISSIONS[key].area === area),
  ]),
) as Readonly<Record<PermissionArea, readonly Permission[]>>;

export function isPermission(value: unknown): value is Permission {
  return typeof value === "string" && Object.hasOwn(PERMISSIONS, value);
}

/** Creating a product means setting its price and stock, so the key carries both. */
const EXTRA_IMPLICATIONS: Readonly<Partial<Record<Permission, readonly Permission[]>>> = {
  "products.create": ["products.edit", "products.price", "products.stock"],
};

/** The keys a key brings with it directly: its area's view key, plus the extra rules above. */
function directImplications(key: Permission): readonly Permission[] {
  const viewKey = `${PERMISSIONS[key].area}.view`;
  const implied = EXTRA_IMPLICATIONS[key] ?? [];
  return isPermission(viewKey) && viewKey !== key ? [viewKey, ...implied] : implied;
}

/** Known keys only, with every key they imply, without duplicates, sorted. Unknown keys are dropped. */
export function closePermissions(keys: Iterable<string>): Permission[] {
  const closed = new Set<Permission>();
  const pending: Permission[] = [];
  for (const key of keys) if (isPermission(key)) pending.push(key);
  for (let key = pending.pop(); key !== undefined; key = pending.pop()) {
    if (closed.has(key)) continue;
    closed.add(key);
    pending.push(...directImplications(key));
  }
  return [...closed].sort(byKey);
}

/** Everything a key brings with it, the key itself excluded: what the matrix ticks and locks. */
export function implicationsOf(key: Permission): Permission[] {
  return closePermissions([key]).filter((implied) => implied !== key);
}

/** The held keys that bring `key` with them: "Included by Create products". */
export function includedBy(key: Permission, held: Iterable<Permission>): Permission[] {
  return closePermissions(held).filter((holder) => holder !== key && implicationsOf(holder).includes(key));
}

/**
 * A role's stored keys as read from the database. Fails closed: anything but an array of strings
 * gives no keys, and unknown keys (one removed from the catalogue since) are dropped.
 */
export function permissionsFromJson(value: unknown): Permission[] {
  if (!Array.isArray(value)) return [];
  return closePermissions(value.filter((entry): entry is string => typeof entry === "string"));
}

/** What a role lets its members do. The Owner role ignores what it stores and holds every key. */
export function effectivePermissions(roleId: string, stored: unknown): Permission[] {
  return roleId === OWNER_ROLE_ID ? [...ALL_PERMISSIONS] : permissionsFromJson(stored);
}
