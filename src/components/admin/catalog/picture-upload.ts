/**
 * Sending one rendered picture to the upload route (POST /api/admin/products/<id>/pictures) and
 * reading its answer. Browser-only.
 */
import { routes } from "@/config/routes";
import type { UploadedPicture } from "@/server/admin";
import type { ActionResult } from "@/types/action";

const UNREADABLE_ANSWER_MESSAGE =
  "A picture could not be sent. Check that you are still signed in and online, then save again.";

/** The SHA-256 the server stored the picture under; throws with a message to show when it was refused. */
export async function uploadPicture(productId: string, picture: Blob, signal?: AbortSignal): Promise<string> {
  const response = await fetch(routes.api.adminProductPictures(productId), {
    method: "POST",
    headers: { "Content-Type": picture.type },
    body: picture,
    credentials: "same-origin",
    cache: "no-store",
    signal,
  });
  const answer = (await response.json().catch(() => null)) as ActionResult<UploadedPicture> | null;
  if (answer?.ok) return answer.data.sha256;
  throw new Error(answer && !answer.ok ? answer.error.message : UNREADABLE_ANSWER_MESSAGE);
}
