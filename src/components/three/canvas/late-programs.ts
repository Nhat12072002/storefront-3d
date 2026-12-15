/**
 * The development check for late shader programs (precompile-scene.tsx): programs that appeared
 * after a point the stage counted as compiled, so a frame linked them. Kept apart from the
 * component so it can be tested without a renderer.
 */

/** Ends the name of a material made only to compile programs ahead of a change (a colourway fade's stand-ins). */
export const WARM_UP_NAME_SUFFIX = "(warm-up)";

/** The name of a stand-in for `name`: "body (warm-up)". three names a program after the material that made it. */
export function warmUpName(name: string): string {
  return `${name} ${WARM_UP_NAME_SUFFIX}`;
}

/** A program as three lists it in `renderer.info.programs`, named after the material that made it. */
interface NamedProgram {
  name: string;
}

/**
 * The programs in `programs` that `known` does not hold, less the ones a warm-up stand-in made: a
 * stand-in is compiled on purpose, outside any frame, before the change that needs its program.
 */
export function latePrograms<P extends NamedProgram>(programs: readonly P[], known: ReadonlySet<P>): P[] {
  return programs.filter((program) => !known.has(program) && !program.name.endsWith(WARM_UP_NAME_SUFFIX));
}
