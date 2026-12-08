/** A configuration problem the person running the seed can fix; its message is enough on its own. */
export class SeedConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SeedConfigError";
  }
}
