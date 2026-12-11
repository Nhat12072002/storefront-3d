/**
 * Staff access rules: the permission catalogue, presets, levels, rank rules, order steps, product
 * field groups and the words for all of them. Pure, no I/O. Client code that needs only `can`
 * imports "./can" directly, which keeps the catalogue out of its bundle.
 */
export * from "./can";
export * from "./events";
export * from "./legacy-role";
export * from "./levels";
export * from "./messages";
export * from "./order-steps";
export * from "./permissions";
export * from "./presets";
export * from "./product-groups";
export * from "./rules";
export * from "./summaries";
