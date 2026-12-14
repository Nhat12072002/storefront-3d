import { workerRecipe } from "./texture-registry";

/**
 * The texture worker's messages, and the work it does for one request. Kept apart from the
 * worker's entry (texture-worker.ts) so tests can run exactly the worker's code in-process.
 */

/** A page asks for the pixels of some recipes, by key. */
export interface TextureRequest {
  id: number;
  keys: readonly string[];
}

/**
 * The worker answers each key on its own as soon as it is built, so a texture needed first is
 * never held back by a slower one, and then says the request is done.
 */
export type TextureReply =
  | { id: number; key: string; width: number; height: number; data: Uint8Array }
  | { id: number; key: string; error: string }
  | { id: number; done: true };

export type PostTextureReply = (reply: TextureReply, transfer: Transferable[]) => void;

export function answerTextureRequest(request: TextureRequest, post: PostTextureReply): void {
  const { id } = request;
  for (const key of request.keys) {
    const recipe = workerRecipe(key);
    if (!recipe) {
      post({ id, key, error: `No worker recipe "${key}"` }, []);
      continue;
    }
    try {
      const { data, width, height } = recipe.create();
      // Transferred, not copied: a 1024 px texture is 4 MB.
      post({ id, key, width, height, data }, [data.buffer]);
    } catch (error) {
      post({ id, key, error: error instanceof Error ? error.message : String(error) }, []);
    }
  }
  post({ id, done: true }, []);
}
