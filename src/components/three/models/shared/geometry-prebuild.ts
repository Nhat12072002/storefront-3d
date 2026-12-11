/**
 * One piece of a model's geometry that can be built ahead of its component, in an idle task of
 * its own, so mounting a stage never builds a whole model in one long task.
 *
 * `key` is exactly the key the component passes to useDisposable or useDisposableRecord for the
 * same resource (for example `${turntableLayoutKey(layout)}:platter`): the component takes the
 * prebuilt value by that key, and a key that differs only costs the prebuild.
 */
export interface GeometryPlanEntry {
  key: string;
  build: () => unknown;
}
