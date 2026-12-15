import { BoxGeometry, Group, Mesh, MeshBasicMaterial, PerspectiveCamera, Vector3 } from "three";
import { describe, expect, it } from "vitest";

import { anchorParts, anchorWorldPosition, localBounds, projectAnchors, projectToFrame } from "@/components/three/stage/part-anchors";

/**
 * Part anchors pin the numbered dots of a parts drawing to a model's named parts: a point of the
 * part's own box, carried with the part as it moves.
 */

function layeredModel() {
  const root = new Group();
  const cup = new Group();
  cup.name = "cup-right";
  cup.position.set(0.1, 0.05, 0);
  root.add(cup);
  // A layer whose mesh sits off its group's origin, as the cup's housing does.
  const housing = new Group();
  housing.name = "housing-right";
  const shell = new Mesh(new BoxGeometry(0.04, 0.06, 0.02), new MeshBasicMaterial());
  shell.position.z = 0.03;
  housing.add(shell);
  cup.add(housing);
  // A hidden layer (the driver while the cup is closed).
  const driver = new Mesh(new BoxGeometry(0.02, 0.02, 0.01), new MeshBasicMaterial());
  driver.name = "driver-right";
  driver.visible = false;
  cup.add(driver);
  return { root, cup, housing, driver };
}

describe("anchorParts", () => {
  it("anchors each named part at its box centre, in its own space", () => {
    const { root } = layeredModel();
    const [housing] = anchorParts(root, ["housing-right"], {});
    expect(housing?.part).toBe("housing-right");
    expect(housing?.local.toArray()).toEqual([0, 0, 0.03]);
  });

  it("skips names the model does not have and keeps the order asked", () => {
    const { root } = layeredModel();
    expect(anchorParts(root, ["driver-right", "cable", "housing-right"], {}).map((anchor) => anchor.part)).toEqual([
      "driver-right",
      "housing-right",
    ]);
  });

  it("measures hidden parts too", () => {
    const { root } = layeredModel();
    expect(anchorParts(root, ["driver-right"], {})).toHaveLength(1);
  });

  it("places the anchor on the box by the part's offset", () => {
    const { root } = layeredModel();
    const [top] = anchorParts(root, ["housing-right"], { "housing-right": [0, 1, 0] });
    expect(top?.local.y).toBeCloseTo(0.03);
    expect(top?.local.z).toBeCloseTo(0.03);
  });

  it("follows its part when the part moves after it was taken", () => {
    const { root, housing } = layeredModel();
    const [anchor] = anchorParts(root, ["housing-right"], {});
    if (!anchor) throw new Error("no anchor");
    const before = anchorWorldPosition(anchor, new Vector3()).clone();
    housing.position.z = 0.05;
    const after = anchorWorldPosition(anchor, new Vector3());
    expect(after.z - before.z).toBeCloseTo(0.05);
    expect(after.x).toBeCloseTo(before.x);
  });

  it("does not depend on where the part was when it was taken", () => {
    const first = layeredModel();
    const second = layeredModel();
    second.housing.position.z = 0.05;
    const [a] = anchorParts(first.root, ["housing-right"], {});
    const [b] = anchorParts(second.root, ["housing-right"], {});
    expect(a?.local.toArray()).toEqual(b?.local.toArray());
  });
});

describe("localBounds", () => {
  it("is empty for an object without meshes", () => {
    expect(localBounds(new Group()).isEmpty()).toBe(true);
  });
});

describe("projections", () => {
  const camera = new PerspectiveCamera(30, 1, 0.01, 10);
  camera.position.set(0, 0, 1);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();

  it("puts a point on the axis in the middle of the still and of the frame", () => {
    const { root } = layeredModel();
    root.position.set(-0.1, -0.05, -0.03);
    const anchors = anchorParts(root, ["housing-right"], {});
    const [point] = projectAnchors(anchors, camera);
    expect(point?.part).toBe("housing-right");
    expect(point?.x).toBeCloseTo(50);
    expect(point?.y).toBeCloseTo(50);

    const out = { x: 0, y: 0 };
    expect(projectToFrame(new Vector3(0, 0, 0), camera, 800, 500, out)).toBe(true);
    expect(out.x).toBeCloseTo(400);
    expect(out.y).toBeCloseTo(250);
  });

  it("reports a point behind the camera", () => {
    expect(projectToFrame(new Vector3(0, 0, 2), camera, 800, 500, { x: 0, y: 0 })).toBe(false);
  });
});
