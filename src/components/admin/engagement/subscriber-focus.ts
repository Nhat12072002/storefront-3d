/**
 * The empty subscriber list's wrapper: where the focus goes when the last row on the page is
 * removed (subscriber-actions.tsx moves it with the kit's focusWhenSettled). In a module of its own,
 * not in the client component, so the server list can read the value itself.
 */
export const SUBSCRIBERS_EMPTY_ID = "newsletter-subscribers-empty";
