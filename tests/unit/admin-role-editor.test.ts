import { describe, expect, it } from "vitest";

import {
  areaLevelsView,
  includedByLabel,
  initialEditorState,
  initialMode,
  keyView,
  reachesActor,
  reviewChanges,
  roleEditorReducer,
  type RoleEditorState,
} from "@/components/admin/roles/role-editor-state";
import { levelOf, levelsOf, keysForLevel } from "@/domain/access/levels";
import { ALL_PERMISSIONS, PERMISSION_AREAS, closePermissions, type Permission } from "@/domain/access/permissions";
import { PRESET_ROLES } from "@/domain/access/presets";
import {
  RESERVED_ROLE_NAME_MESSAGE,
  copyRoleName,
  normalizeRoleName,
  parseNewRoleSearch,
  parseRoleReturnTo,
  roleSheetSchema,
} from "@/lib/validation/admin/roles";

/**
 * The role editor's state as the screen drives it: Basic levels and Detailed boxes change one closed
 * set, switching modes never loses a key, keys the actor lacks stay out, and the review lists what a
 * save would change. Then the role sheet's input rules.
 */

const everything = (keys: readonly Permission[] = []): RoleEditorState => initialEditorState(keys, ALL_PERMISSIONS);
const presetKeys = (id: string) => PRESET_ROLES.find((role) => role.id === id)?.permissions ?? [];

describe("the role editor's state", () => {
  it("starts in Basic for a blank role and for a set on levels, in Detailed for a custom mix", () => {
    expect(initialMode([])).toBe("basic");
    expect(initialMode(keysForLevel("orders", "edit"))).toBe("basic");
    // Catalog editor: products at Edit, categories at Full.
    expect(initialMode(presetKeys("role-catalog"))).toBe("basic");
    // Warehouse holds stock without the rest of Edit: products is custom.
    expect(initialMode(presetKeys("role-warehouse"))).toBe("detailed");
  });

  it("round-trips every level of every area through Basic and Detailed", () => {
    for (const area of PERMISSION_AREAS) {
      for (const level of levelsOf(area)) {
        let state = everything();
        state = roleEditorReducer(state, { type: "level", area, level });
        expect(state.keys).toEqual(keysForLevel(area, level));
        expect(levelOf(area, state.keys)).toBe(level);
        // Switching to Detailed and back keeps the keys and the level.
        state = roleEditorReducer(state, { type: "mode", mode: "detailed" });
        state = roleEditorReducer(state, { type: "mode", mode: "basic" });
        expect(state.keys).toEqual(keysForLevel(area, level));
        expect(areaLevelsView(state, area).state).toBe(level);
      }
    }
  });

  it("keeps a Detailed custom mix when switching to Basic, and shows the area as custom", () => {
    let state = everything();
    state = roleEditorReducer(state, { type: "mode", mode: "detailed" });
    state = roleEditorReducer(state, { type: "toggle", key: "orders.refund", checked: true });
    expect(state.keys).toEqual(["orders.refund", "orders.view"]);
    state = roleEditorReducer(state, { type: "mode", mode: "basic" });
    expect(state.keys).toEqual(["orders.refund", "orders.view"]);
    const orders = areaLevelsView(state, "orders");
    expect(orders.state).toBe("custom");
    expect(orders.levels.every((level) => !level.checked)).toBe(true);
  });

  it("replaces only the area's keys when a level is picked over a custom mix", () => {
    let state = everything(["orders.refund", "products.stock", "audit.view"]);
    state = roleEditorReducer(state, { type: "level", area: "orders", level: "view" });
    expect(state.keys).toEqual(closePermissions(["orders.view", "products.stock", "audit.view"]));
    state = roleEditorReducer(state, { type: "level", area: "products", level: "none" });
    expect(state.keys).toEqual(["audit.view", "orders.view"]);
  });

  it("ticks what a key brings and locks it with the key that brings it", () => {
    let state = everything();
    state = roleEditorReducer(state, { type: "toggle", key: "products.create", checked: true });
    expect(state.keys).toEqual(
      closePermissions(["products.create", "products.edit", "products.price", "products.stock", "products.view"]),
    );
    const price = keyView(state, "products.price");
    expect(price).toMatchObject({ checked: true, lock: { kind: "implied", by: ["products.create"] } });
    expect(includedByLabel(["products.create"])).toBe("Included by Create products");
    expect(keyView(state, "products.view").lock).toMatchObject({ kind: "implied" });

    // An implied key cannot be unticked on its own; the key that brings it can.
    expect(roleEditorReducer(state, { type: "toggle", key: "products.price", checked: false })).toBe(state);
    state = roleEditorReducer(state, { type: "toggle", key: "products.create", checked: false });
    expect(state.keys).toEqual(closePermissions(["products.edit", "products.price", "products.stock", "products.view"]));
    expect(keyView(state, "products.price").lock).toBeNull();
  });

  it("never adds a key the actor lacks, by box or by level", () => {
    // A Manager: no refund, no mark paid.
    const managerKeys = presetKeys("role-manager");
    const state = initialEditorState([], managerKeys);
    expect(roleEditorReducer(state, { type: "toggle", key: "orders.refund", checked: true })).toBe(state);
    expect(roleEditorReducer(state, { type: "level", area: "orders", level: "full" })).toBe(state);
    expect(keyView(state, "orders.refund").lock).toEqual({ kind: "not_held" });

    const orders = areaLevelsView(state, "orders");
    expect(orders.levels.find((level) => level.level === "full")?.isBlocked).toBe(true);
    expect(orders.levels.find((level) => level.level === "edit")?.isBlocked).toBe(false);
    expect(roleEditorReducer(state, { type: "level", area: "orders", level: "edit" }).keys).toEqual(
      keysForLevel("orders", "edit"),
    );
  });

  it("says when the set reaches the actor's own access, unless the actor is an Owner", () => {
    const managerKeys = presetKeys("role-manager");
    expect(reachesActor(managerKeys, managerKeys, true)).toBe(true);
    expect(reachesActor(managerKeys.slice(1), managerKeys, true)).toBe(false);
    expect(reachesActor(ALL_PERMISSIONS, ALL_PERMISSIONS, false)).toBe(false);
  });

  it("resets to stored keys after a save", () => {
    let state = everything(["orders.view"]);
    state = roleEditorReducer(state, { type: "toggle", key: "reviews.moderate", checked: true });
    state = roleEditorReducer(state, { type: "reset", keys: ["audit.view"] });
    expect(state.keys).toEqual(["audit.view"]);
  });
});

describe("the review before a save", () => {
  it("lists additions and removals by area, money and access first, and asks the password only for additions", () => {
    const stored = { name: "Support", description: "Answers customers.", keys: presetKeys("role-support") };
    const next = {
      ...stored,
      keys: closePermissions([...stored.keys.filter((key) => key !== "reviews.moderate"), "orders.fulfil", "orders.refund"]),
    };
    const review = reviewChanges(stored, next);
    expect(review.addedCount).toBe(2);
    expect(review.added.map((group) => group.area)).toEqual(["orders"]);
    // The refund (money) comes before fulfilment within the area.
    expect(review.added[0]?.keys).toEqual(["orders.refund", "orders.fulfil"]);
    expect(review.removed.map((group) => group.keys)).toEqual([["reviews.moderate"]]);
    expect(review.needsPassword).toBe(true);
    expect(review.hasChanges).toBe(true);

    const removalOnly = reviewChanges(stored, { ...stored, keys: stored.keys.filter((key) => key !== "reviews.moderate") });
    expect(removalOnly.needsPassword).toBe(false);
  });

  it("puts areas with money or access keys before the others", () => {
    const review = reviewChanges(
      { name: "A", description: "", keys: [] },
      { name: "A", description: "", keys: closePermissions(["reviews.view", "users.view", "coupons.view"]) },
    );
    expect(review.added.map((group) => group.area)).toEqual(["coupons", "users", "reviews"]);
  });

  it("notices a rename and a new description, and nothing at all", () => {
    const stored = { name: "Support", description: "Answers customers.", keys: presetKeys("role-support") };
    expect(reviewChanges(stored, { ...stored, name: "Support desk" }).name).toEqual({ from: "Support", to: "Support desk" });
    expect(reviewChanges(stored, { ...stored, description: "" }).descriptionChanged).toBe(true);
    expect(reviewChanges(stored, stored).hasChanges).toBe(false);
  });
});

describe("the role sheet's input", () => {
  const valid = {
    name: "  Night   shift ",
    description: " Packs at night. ",
    permissions: ["orders.fulfil"],
    version: "3",
    fromRoleId: "",
    returnTo: "",
    currentPassword: "",
  };

  it("saves names as they read, keys closed, and ignores any returnTo but the add-account form", () => {
    const parsed = roleSheetSchema.parse(valid);
    expect(parsed).toMatchObject({
      name: "Night shift",
      description: "Packs at night.",
      permissions: ["orders.fulfil", "orders.view"],
      version: 3,
      fromRoleId: null,
      returnTo: null,
    });
    expect(roleSheetSchema.parse({ ...valid, returnTo: "new-account" }).returnTo).toBe("new-account");
    expect(roleSheetSchema.parse({ ...valid, returnTo: "https://evil.example" }).returnTo).toBeNull();
    expect(parseRoleReturnTo("/admin/users/new")).toBeNull();
  });

  it("refuses reserved, short, long and missing names", () => {
    for (const name of ["Owner", " customer ", "NONE"]) {
      const result = roleSheetSchema.safeParse({ ...valid, name });
      expect(result.success).toBe(false);
      expect(result.error?.issues[0]?.message).toBe(RESERVED_ROLE_NAME_MESSAGE);
    }
    for (const name of ["", "A", "x".repeat(41)]) expect(roleSheetSchema.safeParse({ ...valid, name }).success).toBe(false);
    expect(roleSheetSchema.safeParse({ ...valid, description: "x".repeat(201) }).success).toBe(false);
  });

  it("refuses unknown keys, no keys and more keys than exist", () => {
    expect(roleSheetSchema.safeParse({ ...valid, permissions: ["orders.view", "orders.teleport"] }).success).toBe(false);
    expect(roleSheetSchema.safeParse({ ...valid, permissions: [] }).success).toBe(false);
    expect(roleSheetSchema.safeParse({ ...valid, permissions: [...ALL_PERMISSIONS, "orders.view"] }).success).toBe(false);
    expect(roleSheetSchema.safeParse({ ...valid, fromRoleId: "../etc" }).success).toBe(false);
  });

  it("names a copy and reads the new-role URL", () => {
    expect(copyRoleName("Support")).toBe("Copy of Support");
    expect(copyRoleName("Support", 2)).toBe("Copy of Support 2");
    expect(copyRoleName("x".repeat(40)).length).toBe(40);
    expect(copyRoleName("x".repeat(40), 3)).toMatch(/ 3$/);
    expect(normalizeRoleName("  a \t b ")).toBe("a b");
    expect(parseNewRoleSearch({ from: "role-support", returnTo: "new-account" })).toEqual({
      fromRoleId: "role-support",
      returnTo: "new-account",
    });
    expect(parseNewRoleSearch({ from: "../x", returnTo: "elsewhere" })).toEqual({ fromRoleId: null, returnTo: null });
  });
});
