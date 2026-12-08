/**
 * Public entry of the model library: the family registry, the descriptor renderer and the
 * helpers page code may need. See docs/3D-ASSETS.md.
 */
export { FAMILY_COMPONENTS, FAMILY_VIEW_PRESETS } from "./registry";
export { ProductModel, type ProductModelProps } from "./product-model";
export { parseDimensions } from "./dimensions";
export type { FamilyModelProps, ModelDimensions, ModelPose } from "./types";
