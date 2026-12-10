import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/cache", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  io: async () => undefined,
}));
vi.mock("next/headers", () => import("./support/request-context"));

import { NextRequest } from "next/server";

import {
  markMessageReadAction,
  removeNewsletterSubscriberAction,
  setMessageStatusAction,
  setReviewStatusAction,
} from "@/actions/admin/engagement";
import { GET as exportSubscribers } from "@/app/(admin)/admin/newsletter/export/route";
import { ContactStatus, OrderStatus, ProductStatus, ReviewStatus, Role } from "@/generated/prisma/enums";
import { createSession } from "@/lib/auth";
import { db } from "@/lib/db";
import {
  MESSAGE_LIST,
  REVIEW_LIST,
  SUBSCRIBER_LIST,
  subscriberExportHref,
} from "@/lib/validation/admin/engagement";
import {
  countNewMessages,
  countPendingReviews,
  formatSubscribersCsv,
  getAdminMessage,
  getNewsletterFigures,
  listAdminMessages,
  listAdminReviews,
  listNewsletterSubscribers,
  listNewsletterSubscribersForExport,
  toCsvField,
  type AdminSubscriberRow,
} from "@/server/admin";
import { CacheTags } from "@/server/cache-tags";

import { hasSeededDatabase } from "../setup/test-db";
import { cacheCalls, resetCacheCalls } from "../stubs/next-cache";
import { createCommerceFixture, type CommerceFixture } from "./support/commerce-fixtures";
import { CookieJar, runInRequest } from "./support/request-context";

/**
 * The admin's engagement area: review moderation, the contact inbox and the newsletter list. Every
 * record is made for this run (names and addresses carry the run id), and every search below includes
 * that id, so the seeded data neither leaks into the results nor changes.
 */

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const NOT_FOUND_DIGEST = "NEXT_HTTP_ERROR_FALLBACK;404";
/** Well-formed, but no row has it. */
const UNKNOWN_ID = "cengagementunknown00000000";
const MALFORMED_ID = "../../etc/passwd";

function ago(milliseconds: number): Date {
  return new Date(Date.now() - milliseconds);
}

function ids(rows: readonly { id: string }[]): string[] {
  return rows.map((row) => row.id);
}

function tagUpdates(): unknown[] {
  return cacheCalls.filter((call) => call.fn === "updateTag").map((call) => call.args[0]);
}

function refreshCount(): number {
  return cacheCalls.filter((call) => call.fn === "refresh").length;
}

describe.skipIf(!hasSeededDatabase)("admin engagement", () => {
  let fixture: CommerceFixture;
  const adminJar = new CookieJar();
  const customerJar = new CookieJar();

  const asAdmin = <T>(work: () => Promise<T>) => runInRequest(adminJar, work);
  const asCustomer = <T>(work: () => Promise<T>) => runInRequest(customerJar, work);
  const signedOut = <T>(work: () => Promise<T>) => runInRequest(new CookieJar(), work);

  async function expectAdminOnly(work: () => Promise<unknown>): Promise<void> {
    await expect(asCustomer(work)).rejects.toMatchObject({ digest: NOT_FOUND_DIGEST });
    await expect(signedOut(work)).rejects.toMatchObject({ digest: expect.stringMatching(/^NEXT_REDIRECT;/) });
  }

  beforeAll(async () => {
    fixture = await createCommerceFixture();
    const admin = await fixture.createCustomer("engagement-admin");
    await db.user.update({ where: { id: admin.id }, data: { role: Role.ADMIN } });
    const customer = await fixture.createCustomer("engagement-customer");
    await runInRequest(adminJar, () => createSession(admin.id));
    await runInRequest(customerJar, () => createSession(customer.id));
  });

  afterAll(async () => {
    const domain = `@itest-${fixture.run}.example`;
    await db.contactMessage.deleteMany({ where: { message: { contains: `ref ${fixture.run}` } } });
    await db.newsletterSubscriber.deleteMany({ where: { email: { endsWith: domain } } });
    // Removes the users (and their sessions) and the products (and their reviews).
    await fixture.destroy();
  });

  beforeEach(() => {
    resetCacheCalls();
  });

  // ───────────────────────────── Reviews ─────────────────────────────

  describe("reviews", () => {
    const reviews = {
      published5: "",
      pendingOld: "",
      pendingNew: "",
      rejected1: "",
      published3: "",
    };

    async function createReview(
      productId: string,
      fields: { rating: number; status: ReviewStatus; authorName: string; title: string; body: string; age: number },
    ): Promise<string> {
      const review = await db.review.create({
        data: {
          productId,
          rating: fields.rating,
          status: fields.status,
          authorName: fields.authorName,
          title: fields.title,
          body: fields.body,
          createdAt: ago(fields.age),
        },
        select: { id: true },
      });
      return review.id;
    }

    async function productRating(productId: string) {
      return db.product.findUniqueOrThrow({
        where: { id: productId },
        select: { ratingAverage: true, ratingCount: true },
      });
    }

    beforeAll(async () => {
      const { plenty, scarce } = fixture.products;
      const run = fixture.run;
      reviews.published5 = await createReview(plenty.id, {
        rating: 5,
        status: ReviewStatus.PUBLISHED,
        authorName: "Ada L.",
        title: "Quiet and warm",
        body: "Lovely in the evening.",
        age: 5 * DAY_MS,
      });
      reviews.pendingOld = await createReview(plenty.id, {
        rating: 2,
        status: ReviewStatus.PENDING,
        authorName: `Bo${run} K.`,
        title: `Hums${run} at low volume`,
        body: "Not what I expected.",
        age: 4 * DAY_MS,
      });
      reviews.pendingNew = await createReview(scarce.id, {
        rating: 4,
        status: ReviewStatus.PENDING,
        authorName: "Cleo M.",
        title: "Good, with one catch",
        body: `The case scratch${run}es easily.`,
        age: 1 * DAY_MS,
      });
      reviews.rejected1 = await createReview(plenty.id, {
        rating: 1,
        status: ReviewStatus.REJECTED,
        authorName: "Dan R.",
        title: "Courier left it outside",
        body: "Not about the product.",
        age: 2 * DAY_MS,
      });
      reviews.published3 = await createReview(scarce.id, {
        rating: 3,
        status: ReviewStatus.PUBLISHED,
        authorName: "Eve S.",
        title: "Fine for the price",
        body: "Does the job.",
        age: 3 * DAY_MS,
      });
      await db.product.update({ where: { id: plenty.id }, data: { ratingAverage: 5, ratingCount: 1 } });
      await db.product.update({ where: { id: scarce.id }, data: { ratingAverage: 3, ratingCount: 1 } });
    });

    const list = (params: Record<string, string>) =>
      asAdmin(() => listAdminReviews(REVIEW_LIST.parse({ q: fixture.run, ...params })));

    it("leads with the queue: pending, then published, then rejected, newest first in each", async () => {
      const result = await list({});
      expect(ids(result.items)).toEqual([
        reviews.pendingNew,
        reviews.pendingOld,
        reviews.published3,
        reviews.published5,
        reviews.rejected1,
      ]);
      expect(result).toMatchObject({ total: 5, page: 1, pageCount: 1 });
    });

    it("gives each row its product, its author and an ISO date", async () => {
      const result = await list({ status: ReviewStatus.PENDING, rating: "4" });
      expect(result.items).toHaveLength(1);
      expect(result.items[0]).toMatchObject({
        id: reviews.pendingNew,
        rating: 4,
        authorName: "Cleo M.",
        status: ReviewStatus.PENDING,
        product: { id: fixture.products.scarce.id, slug: fixture.products.scarce.slug, isInStore: true },
      });
      expect(new Date(result.items[0].createdAt).toISOString()).toBe(result.items[0].createdAt);
    });

    it("filters by status and rating, and ignores filter values that do not exist", async () => {
      expect(ids((await list({ status: ReviewStatus.PUBLISHED })).items)).toEqual([
        reviews.published3,
        reviews.published5,
      ]);
      expect(ids((await list({ rating: "2" })).items)).toEqual([reviews.pendingOld]);
      expect((await list({ status: "LIVE", rating: "9" })).total).toBe(5);
    });

    it("searches the product name, the author, the title and the text", async () => {
      const run = fixture.run;
      expect(ids((await list({ q: `bo${run}` })).items)).toEqual([reviews.pendingOld]);
      expect(ids((await list({ q: `HUMS${run}` })).items)).toEqual([reviews.pendingOld]);
      expect(ids((await list({ q: `scratch${run}` })).items)).toEqual([reviews.pendingNew]);
      // The fixture products are named "Fixture <slug>".
      expect(ids((await list({ q: fixture.products.scarce.slug })).items)).toEqual([
        reviews.pendingNew,
        reviews.published3,
      ]);
    });

    it("sorts by rating either way and by date", async () => {
      const ratings = async (params: Record<string, string>) => (await list(params)).items.map((row) => row.rating);
      expect(await ratings({ sort: "rating" })).toEqual([5, 4, 3, 2, 1]);
      expect(await ratings({ sort: "rating", dir: "asc" })).toEqual([1, 2, 3, 4, 5]);
      expect(ids((await list({ sort: "date" })).items)).toEqual([
        reviews.pendingNew,
        reviews.rejected1,
        reviews.published3,
        reviews.pendingOld,
        reviews.published5,
      ]);
    });

    it("clamps a page past the end to the last page", async () => {
      const result = await list({ page: "9" });
      expect(result).toMatchObject({ page: 1, pageCount: 1, total: 5 });
      expect(result.items).toHaveLength(5);
    });

    it("is for admins only, and so is changing a status", async () => {
      await expectAdminOnly(() => listAdminReviews(REVIEW_LIST.parse({})));
      await expectAdminOnly(() => countPendingReviews());
      await expectAdminOnly(() =>
        setReviewStatusAction({ reviewId: reviews.pendingOld, status: ReviewStatus.PUBLISHED }),
      );
      const review = await db.review.findUniqueOrThrow({ where: { id: reviews.pendingOld } });
      expect(review.status).toBe(ReviewStatus.PENDING);
      expect(cacheCalls).toEqual([]);
    });

    it("publishes a review, recomputes the product's rating and expires what the store reads", async () => {
      const { plenty } = fixture.products;
      const pendingBefore = await asAdmin(() => countPendingReviews());

      const result = await asAdmin(() =>
        setReviewStatusAction({ reviewId: reviews.pendingOld, status: ReviewStatus.PUBLISHED }),
      );
      expect(result).toEqual({
        ok: true,
        data: { status: ReviewStatus.PUBLISHED, previous: ReviewStatus.PENDING, changed: true },
        message: "Review published. It shows on the product page.",
      });
      expect(await productRating(plenty.id)).toEqual({ ratingAverage: 3.5, ratingCount: 2 });
      expect(await asAdmin(() => countPendingReviews())).toBe(pendingBefore - 1);
      expect(tagUpdates()).toEqual(
        expect.arrayContaining([CacheTags.reviews(plenty.id), CacheTags.products, CacheTags.product(plenty.slug)]),
      );

      const back = await asAdmin(() =>
        setReviewStatusAction({ reviewId: reviews.pendingOld, status: ReviewStatus.PENDING }),
      );
      expect(back.ok && back.data.changed).toBe(true);
      expect(await productRating(plenty.id)).toEqual({ ratingAverage: 5, ratingCount: 1 });
    });

    it("takes a rejected review out of the rating, down to none", async () => {
      const { plenty } = fixture.products;
      const rejected = await asAdmin(() =>
        setReviewStatusAction({ reviewId: reviews.published5, status: ReviewStatus.REJECTED }),
      );
      expect(rejected.ok && rejected.data).toEqual({
        status: ReviewStatus.REJECTED,
        previous: ReviewStatus.PUBLISHED,
        changed: true,
      });
      expect(await productRating(plenty.id)).toEqual({ ratingAverage: 0, ratingCount: 0 });

      await asAdmin(() => setReviewStatusAction({ reviewId: reviews.published5, status: ReviewStatus.PUBLISHED }));
      expect(await productRating(plenty.id)).toEqual({ ratingAverage: 5, ratingCount: 1 });
    });

    it("writes nothing when the review already has the status, and re-renders the list", async () => {
      const before = await db.review.findUniqueOrThrow({ where: { id: reviews.published3 } });
      const result = await asAdmin(() =>
        setReviewStatusAction({ reviewId: reviews.published3, status: ReviewStatus.PUBLISHED }),
      );
      expect(result.ok && result.data).toEqual({
        status: ReviewStatus.PUBLISHED,
        previous: ReviewStatus.PUBLISHED,
        changed: false,
      });
      const after = await db.review.findUniqueOrThrow({ where: { id: reviews.published3 } });
      expect(after.updatedAt).toEqual(before.updatedAt);
      expect(tagUpdates()).toEqual([]);
      expect(refreshCount()).toBe(1);
    });

    it("reports the status it really replaced, and undoes back to it", async () => {
      // A stale tab still shows the review as published; meanwhile another admin rejected it.
      await asAdmin(() => setReviewStatusAction({ reviewId: reviews.published3, status: ReviewStatus.REJECTED }));
      const back = await asAdmin(() =>
        setReviewStatusAction({ reviewId: reviews.published3, status: ReviewStatus.PENDING }),
      );
      expect(back.ok && back.data).toEqual({
        status: ReviewStatus.PENDING,
        previous: ReviewStatus.REJECTED,
        changed: true,
      });

      // The undo sends the replaced status back, on the condition that the review is still pending.
      const undo = await asAdmin(() =>
        setReviewStatusAction({ reviewId: reviews.published3, status: ReviewStatus.REJECTED, from: ReviewStatus.PENDING }),
      );
      expect(undo.ok && undo.data).toEqual({
        status: ReviewStatus.REJECTED,
        previous: ReviewStatus.PENDING,
        changed: true,
      });

      await asAdmin(() => setReviewStatusAction({ reviewId: reviews.published3, status: ReviewStatus.PUBLISHED }));
      expect(await productRating(fixture.products.scarce.id)).toEqual({ ratingAverage: 3, ratingCount: 1 });
    });

    it("refuses an undo once the review has changed again, and writes nothing", async () => {
      const { plenty } = fixture.products;
      const published = await asAdmin(() =>
        setReviewStatusAction({ reviewId: reviews.pendingOld, status: ReviewStatus.PUBLISHED }),
      );
      expect(published.ok && published.data.previous).toBe(ReviewStatus.PENDING);
      // Before the undo arrives, the review is rejected (another tab, or the same row's Reject).
      await asAdmin(() => setReviewStatusAction({ reviewId: reviews.pendingOld, status: ReviewStatus.REJECTED }));
      const ratingBefore = await productRating(plenty.id);
      resetCacheCalls();

      const undo = await asAdmin(() =>
        setReviewStatusAction({ reviewId: reviews.pendingOld, status: ReviewStatus.PENDING, from: ReviewStatus.PUBLISHED }),
      );
      expect(undo).toEqual({
        ok: false,
        error: {
          code: "CONFLICT",
          message: "This review changed meanwhile, so nothing was changed. The list is up to date again.",
        },
      });
      const review = await db.review.findUniqueOrThrow({ where: { id: reviews.pendingOld } });
      expect(review.status).toBe(ReviewStatus.REJECTED);
      expect(await productRating(plenty.id)).toEqual(ratingBefore);
      expect(tagUpdates()).toEqual([]);
      expect(refreshCount()).toBe(1);

      await asAdmin(() => setReviewStatusAction({ reviewId: reviews.pendingOld, status: ReviewStatus.PENDING }));
      expect(await productRating(plenty.id)).toEqual({ ratingAverage: 5, ratingCount: 1 });
    });

    it("words the outcome for a product that has no page in the store", async () => {
      const { scarce } = fixture.products;
      await db.product.update({ where: { id: scarce.id }, data: { status: ProductStatus.DRAFT } });
      try {
        const rows = await list({ q: scarce.slug });
        expect(rows.items.every((row) => row.product.isInStore === false)).toBe(true);
        const published = await asAdmin(() =>
          setReviewStatusAction({ reviewId: reviews.pendingNew, status: ReviewStatus.PUBLISHED }),
        );
        expect(published.ok && published.message).toBe("Review published. It shows once the product is in the store.");
        await asAdmin(() => setReviewStatusAction({ reviewId: reviews.pendingNew, status: ReviewStatus.PENDING }));
      } finally {
        await db.product.update({ where: { id: scarce.id }, data: { status: ProductStatus.ACTIVE } });
      }
      expect(await productRating(scarce.id)).toEqual({ ratingAverage: 3, ratingCount: 1 });
    });

    it("refuses an unknown review, a malformed id and a status that does not exist", async () => {
      const unknown = await asAdmin(() =>
        setReviewStatusAction({ reviewId: UNKNOWN_ID, status: ReviewStatus.PUBLISHED }),
      );
      expect(unknown).toEqual({ ok: false, error: { code: "NOT_FOUND", message: "This review no longer exists." } });

      const malformed = await asAdmin(() =>
        setReviewStatusAction({ reviewId: MALFORMED_ID, status: ReviewStatus.PUBLISHED }),
      );
      expect(malformed).toEqual({ ok: false, error: { code: "VALIDATION", message: "This review does not exist." } });

      const badStatus = await asAdmin(() =>
        setReviewStatusAction({ reviewId: reviews.pendingNew, status: "LIVE" as ReviewStatus }),
      );
      expect(badStatus).toEqual({ ok: false, error: { code: "VALIDATION", message: "Choose a review status." } });

      const notAnObject = await asAdmin(() => setReviewStatusAction(null as never));
      expect(notAnObject).toEqual({
        ok: false,
        error: { code: "VALIDATION", message: "This change could not be made." },
      });

      const review = await db.review.findUniqueOrThrow({ where: { id: reviews.pendingNew } });
      expect(review.status).toBe(ReviewStatus.PENDING);
      expect(tagUpdates()).toEqual([]);
    });
  });

  // ───────────────────────────── Messages ─────────────────────────────

  describe("messages", () => {
    const messages = { orderNamed: "", orderWithoutPrefix: "", archived: "", unknownOrder: "" };
    let order: { id: string; number: string; email: string; status: OrderStatus };

    async function createMessage(fields: {
      name: string;
      email: string;
      topic: string;
      orderNumber: string | null;
      status: ContactStatus;
      age: number;
    }): Promise<string> {
      const message = await db.contactMessage.create({
        data: {
          name: fields.name,
          email: fields.email,
          topic: fields.topic,
          orderNumber: fields.orderNumber,
          status: fields.status,
          message: `Written by an integration test, ref ${fixture.run}.`,
          createdAt: ago(fields.age),
        },
        select: { id: true },
      });
      return message.id;
    }

    async function statusOf(messageId: string): Promise<ContactStatus> {
      return (await db.contactMessage.findUniqueOrThrow({ where: { id: messageId } })).status;
    }

    beforeAll(async () => {
      order = await db.order.findFirstOrThrow({
        where: { number: { startsWith: "SOT-" } },
        orderBy: { createdAt: "asc" },
        select: { id: true, number: true, email: true, status: true },
      });
      messages.orderNamed = await createMessage({
        name: `Ines${fixture.run} Holm`,
        email: fixture.email("ines"),
        topic: "order",
        orderNumber: order.number,
        status: ContactStatus.NEW,
        age: 1 * HOUR_MS,
      });
      messages.orderWithoutPrefix = await createMessage({
        name: "Jon Berg",
        email: order.email,
        topic: "returns",
        orderNumber: order.number.replace(/^SOT-/, ""),
        status: ContactStatus.READ,
        age: 2 * HOUR_MS,
      });
      messages.archived = await createMessage({
        name: "Kai Lund",
        email: fixture.email("kai"),
        topic: "product",
        orderNumber: null,
        status: ContactStatus.ARCHIVED,
        age: 3 * HOUR_MS,
      });
      messages.unknownOrder = await createMessage({
        name: "Lea Moss",
        email: fixture.email("lea"),
        topic: "other",
        orderNumber: `SOT-ZZ${fixture.run.toUpperCase()}`,
        status: ContactStatus.NEW,
        age: 4 * HOUR_MS,
      });
    });

    const list = (params: Record<string, string>) =>
      asAdmin(() => listAdminMessages(MESSAGE_LIST.parse({ q: `ref ${fixture.run}`, ...params })));

    it("shows new and read messages, newest first, and keeps the archive out of the inbox", async () => {
      const result = await list({});
      expect(ids(result.items)).toEqual([messages.orderNamed, messages.orderWithoutPrefix, messages.unknownOrder]);
      expect(result.total).toBe(3);
      expect(result.items[0]).toMatchObject({ topic: "order", orderNumber: order.number, status: ContactStatus.NEW });
    });

    it("filters by status and topic", async () => {
      expect(ids((await list({ status: ContactStatus.ARCHIVED })).items)).toEqual([messages.archived]);
      expect(ids((await list({ status: ContactStatus.NEW })).items)).toEqual([
        messages.orderNamed,
        messages.unknownOrder,
      ]);
      expect(ids((await list({ topic: "returns" })).items)).toEqual([messages.orderWithoutPrefix]);
      expect((await list({ topic: "billing", status: "SPAM" })).total).toBe(3);
    });

    it("searches the name, the email, the order number and the text, oldest first on request", async () => {
      const search = async (q: string) =>
        ids((await asAdmin(() => listAdminMessages(MESSAGE_LIST.parse({ q })))).items);
      expect(await search(`ines${fixture.run}`)).toEqual([messages.orderNamed]);
      expect(await search(fixture.email("lea"))).toEqual([messages.unknownOrder]);
      expect(await search(`zz${fixture.run}`)).toEqual([messages.unknownOrder]);
      expect(ids((await list({ dir: "asc" })).items)).toEqual([
        messages.unknownOrder,
        messages.orderWithoutPrefix,
        messages.orderNamed,
      ]);
    });

    it("links the order a message names, with or without the prefix, and says whether the email typed is the order's", async () => {
      const named = await asAdmin(() => getAdminMessage(messages.orderNamed));
      expect(named?.order).toEqual({
        id: order.id,
        number: order.number,
        status: order.status,
        isSameEmail: false,
      });
      const withoutPrefix = await asAdmin(() => getAdminMessage(messages.orderWithoutPrefix));
      expect(withoutPrefix?.order).toMatchObject({ id: order.id, isSameEmail: true });
      expect((await asAdmin(() => getAdminMessage(messages.unknownOrder)))?.order).toBeNull();
      expect((await asAdmin(() => getAdminMessage(messages.archived)))?.order).toBeNull();
    });

    it("reads a message without changing it, and finds nothing for an unknown or malformed id", async () => {
      const message = await asAdmin(() => getAdminMessage(messages.orderNamed));
      expect(message).toMatchObject({ id: messages.orderNamed, status: ContactStatus.NEW });
      expect(await statusOf(messages.orderNamed)).toBe(ContactStatus.NEW);
      expect(await asAdmin(() => getAdminMessage(UNKNOWN_ID))).toBeNull();
      expect(await asAdmin(() => getAdminMessage(MALFORMED_ID))).toBeNull();
    });

    it("is for admins only, and so is every status change", async () => {
      await expectAdminOnly(() => listAdminMessages(MESSAGE_LIST.parse({})));
      await expectAdminOnly(() => getAdminMessage(messages.orderNamed));
      await expectAdminOnly(() => countNewMessages());
      await expectAdminOnly(() =>
        setMessageStatusAction({ messageId: messages.orderNamed, status: ContactStatus.ARCHIVED }),
      );
      await expectAdminOnly(() => markMessageReadAction(messages.orderNamed));
      expect(await statusOf(messages.orderNamed)).toBe(ContactStatus.NEW);
      expect(cacheCalls).toEqual([]);
    });

    it("marks a message read when it is opened, once, and only from new", async () => {
      const newBefore = await asAdmin(() => countNewMessages());
      const first = await asAdmin(() => markMessageReadAction(messages.orderNamed));
      expect(first).toEqual({ ok: true, data: { changed: true } });
      expect(await statusOf(messages.orderNamed)).toBe(ContactStatus.READ);
      expect(await asAdmin(() => countNewMessages())).toBe(newBefore - 1);
      expect(refreshCount()).toBe(1);

      const second = await asAdmin(() => markMessageReadAction(messages.orderNamed));
      expect(second).toEqual({ ok: true, data: { changed: false } });
      expect(refreshCount()).toBe(1);

      const archived = await asAdmin(() => markMessageReadAction(messages.archived));
      expect(archived).toEqual({ ok: true, data: { changed: false } });
      expect(await statusOf(messages.archived)).toBe(ContactStatus.ARCHIVED);

      const unread = await asAdmin(() =>
        setMessageStatusAction({ messageId: messages.orderNamed, status: ContactStatus.NEW }),
      );
      expect(unread).toEqual({
        ok: true,
        data: { status: ContactStatus.NEW, changed: true },
        message: "Marked as unread.",
      });
      expect(await statusOf(messages.orderNamed)).toBe(ContactStatus.NEW);
    });

    it("archives a message out of the inbox and restores it", async () => {
      const archived = await asAdmin(() =>
        setMessageStatusAction({ messageId: messages.orderWithoutPrefix, status: ContactStatus.ARCHIVED }),
      );
      expect(archived).toEqual({
        ok: true,
        data: { status: ContactStatus.ARCHIVED, changed: true },
        message: "Message archived.",
      });
      expect(ids((await list({})).items)).not.toContain(messages.orderWithoutPrefix);
      expect(refreshCount()).toBe(1);

      const again = await asAdmin(() =>
        setMessageStatusAction({ messageId: messages.orderWithoutPrefix, status: ContactStatus.ARCHIVED }),
      );
      expect(again.ok && again.data.changed).toBe(false);

      const restored = await asAdmin(() =>
        setMessageStatusAction({ messageId: messages.orderWithoutPrefix, status: ContactStatus.READ }),
      );
      expect(restored.ok && restored.message).toBe("Message restored to the inbox.");
      expect(await statusOf(messages.orderWithoutPrefix)).toBe(ContactStatus.READ);

      const read = await asAdmin(() =>
        setMessageStatusAction({ messageId: messages.orderWithoutPrefix, status: ContactStatus.NEW }),
      );
      expect(read.ok && read.message).toBe("Marked as unread.");
      await asAdmin(() => setMessageStatusAction({ messageId: messages.orderWithoutPrefix, status: ContactStatus.READ }));
    });

    it("refuses an unknown message, a malformed id and a status that does not exist", async () => {
      expect(
        await asAdmin(() => setMessageStatusAction({ messageId: UNKNOWN_ID, status: ContactStatus.READ })),
      ).toEqual({ ok: false, error: { code: "NOT_FOUND", message: "This message no longer exists." } });
      expect(await asAdmin(() => markMessageReadAction(UNKNOWN_ID))).toEqual({
        ok: false,
        error: { code: "NOT_FOUND", message: "This message no longer exists." },
      });
      expect(await asAdmin(() => markMessageReadAction(MALFORMED_ID))).toEqual({
        ok: false,
        error: { code: "VALIDATION", message: "This message does not exist." },
      });
      expect(
        await asAdmin(() =>
          setMessageStatusAction({ messageId: messages.unknownOrder, status: "DELETED" as ContactStatus }),
        ),
      ).toEqual({ ok: false, error: { code: "VALIDATION", message: "Choose a message status." } });
      expect(await statusOf(messages.unknownOrder)).toBe(ContactStatus.NEW);
    });
  });

  // ───────────────────────────── Newsletter ─────────────────────────────

  describe("newsletter", () => {
    const subscribers = { recent: "", unsubscribed: "", older: "" };

    async function createSubscriber(fields: {
      label: string;
      source: string | null;
      age: number;
      unsubscribedAge?: number;
    }): Promise<string> {
      const subscriber = await db.newsletterSubscriber.create({
        data: {
          email: fixture.email(fields.label),
          source: fields.source,
          createdAt: ago(fields.age),
          unsubscribedAt: fields.unsubscribedAge === undefined ? null : ago(fields.unsubscribedAge),
        },
        select: { id: true },
      });
      return subscriber.id;
    }

    beforeAll(async () => {
      subscribers.recent = await createSubscriber({ label: "ana", source: "footer", age: 2 * DAY_MS });
      subscribers.unsubscribed = await createSubscriber({
        label: "ben",
        source: "checkout",
        age: 10 * DAY_MS,
        unsubscribedAge: 1 * DAY_MS,
      });
      subscribers.older = await createSubscriber({ label: "cy", source: null, age: 40 * DAY_MS });
    });

    const domain = () => `itest-${fixture.run}.example`;
    const query = (params: Record<string, string>) => SUBSCRIBER_LIST.parse({ q: domain(), ...params });
    const list = (params: Record<string, string>) => asAdmin(() => listNewsletterSubscribers(query(params)));

    it("lists subscribers newest first, and oldest first on request", async () => {
      expect(ids((await list({})).items)).toEqual([subscribers.recent, subscribers.unsubscribed, subscribers.older]);
      expect(ids((await list({ dir: "asc" })).items)).toEqual([
        subscribers.older,
        subscribers.unsubscribed,
        subscribers.recent,
      ]);
    });

    it("filters by status and source, an unrecorded source included", async () => {
      expect(ids((await list({ status: "subscribed" })).items)).toEqual([subscribers.recent, subscribers.older]);
      expect(ids((await list({ status: "unsubscribed" })).items)).toEqual([subscribers.unsubscribed]);
      expect(ids((await list({ source: "footer" })).items)).toEqual([subscribers.recent]);
      expect(ids((await list({ source: "none" })).items)).toEqual([subscribers.older]);
      expect((await list({ source: "billboard", status: "bounced" })).total).toBe(3);
    });

    it("searches the address whatever its case", async () => {
      const result = await asAdmin(() =>
        listNewsletterSubscribers(SUBSCRIBER_LIST.parse({ q: fixture.email("ANA").toUpperCase() })),
      );
      expect(ids(result.items)).toEqual([subscribers.recent]);
      expect(result.items[0]).toMatchObject({ email: fixture.email("ana"), source: "footer", unsubscribedAt: null });
    });

    it("counts the list and the sign-ups of the last 30 days against the 30 before", async () => {
      const before = await asAdmin(() => getNewsletterFigures());
      const extra = await createSubscriber({ label: "dee", source: "home", age: HOUR_MS });
      const older = await createSubscriber({ label: "eli", source: "home", age: 45 * DAY_MS, unsubscribedAge: DAY_MS });
      const after = await asAdmin(() => getNewsletterFigures());
      await db.newsletterSubscriber.deleteMany({ where: { id: { in: [extra, older] } } });

      expect(after.subscribed).toBe(before.subscribed + 1);
      expect(after.unsubscribed).toBe(before.unsubscribed + 1);
      expect(after.joinedRecently).toBe(before.joinedRecently + 1);
      expect(after.joinedBefore).toBe(before.joinedBefore + 1);
      expect(Date.now() - new Date(after.recentSince).getTime()).toBeGreaterThanOrEqual(30 * DAY_MS);
      expect(Date.now() - new Date(after.recentSince).getTime()).toBeLessThan(30 * DAY_MS + 60_000);
    });

    it("removes a subscriber for good, for admins only", async () => {
      const doomed = await createSubscriber({ label: "fay", source: "home", age: DAY_MS });
      await expectAdminOnly(() => removeNewsletterSubscriberAction(doomed));
      await expectAdminOnly(() => listNewsletterSubscribers(SUBSCRIBER_LIST.parse({})));
      await expectAdminOnly(() => getNewsletterFigures());
      expect(await db.newsletterSubscriber.count({ where: { id: doomed } })).toBe(1);

      const removed = await asAdmin(() => removeNewsletterSubscriberAction(doomed));
      expect(removed).toEqual({
        ok: true,
        data: { email: fixture.email("fay") },
        message: `${fixture.email("fay")} is off the list.`,
      });
      expect(await db.newsletterSubscriber.count({ where: { id: doomed } })).toBe(0);
      expect(refreshCount()).toBe(1);

      expect(await asAdmin(() => removeNewsletterSubscriberAction(doomed))).toEqual({
        ok: false,
        error: { code: "NOT_FOUND", message: "This address is no longer on the list." },
      });
      expect(await asAdmin(() => removeNewsletterSubscriberAction(MALFORMED_ID))).toEqual({
        ok: false,
        error: { code: "VALIDATION", message: "This subscriber does not exist." },
      });
    });

    it("exports the whole filtered list, not one page of it", async () => {
      // More matching rows than the largest page, so neither the page nor the page size can hide.
      const extra = SUBSCRIBER_LIST.pageSizes.at(-1)! + 5;
      const bulkLabel = (index: number) => `bulk-${String(index).padStart(3, "0")}`;
      await db.newsletterSubscriber.createMany({
        data: Array.from({ length: extra }, (_, index) => ({
          email: fixture.email(bulkLabel(index)),
          source: "footer",
          createdAt: ago(20 * DAY_MS + index * HOUR_MS),
        })),
      });
      try {
        const filtered = query({ status: "subscribed", page: "2" });
        const rows = await asAdmin(() => listNewsletterSubscribersForExport(filtered));
        expect(rows).toHaveLength(extra + 2);
        expect(rows[0].id).toBe(subscribers.recent);
        expect(rows.at(-1)?.id).toBe(subscribers.older);
        const page = await asAdmin(() => listNewsletterSubscribers(filtered));
        expect(rows.length).toBeGreaterThan(page.items.length);

        const response = await asAdmin(() =>
          exportSubscribers(
            new NextRequest(`http://localhost/admin/newsletter/export?q=${domain()}&status=subscribed&page=2&per=25`),
          ),
        );
        const lines = (await response.text()).split("\r\n");
        // The header, one line per subscriber, and the empty string after the last line break.
        expect(lines).toHaveLength(extra + 2 + 2);
      } finally {
        await db.newsletterSubscriber.deleteMany({ where: { email: { startsWith: "bulk-", endsWith: `@${domain()}` } } });
      }
    });

    it("points the export link at the list's search and filters, without its page", () => {
      const href = subscriberExportHref(
        SUBSCRIBER_LIST.parse({ q: "ana", status: "subscribed", source: "none", page: "3", per: "50" }),
      );
      const url = new URL(href, "http://localhost");
      expect(url.pathname).toBe("/admin/newsletter/export");
      expect(Object.fromEntries(url.searchParams)).toEqual({ q: "ana", status: "subscribed", source: "none" });
    });

    describe("the CSV route", () => {
      const request = (search: string) => new NextRequest(`http://localhost/admin/newsletter/export?${search}`);

      it("answers an admin with the filtered list as a CSV attachment", async () => {
        const response = await asAdmin(() =>
          exportSubscribers(request(`q=${encodeURIComponent(domain())}&status=subscribed`)),
        );
        expect(response.status).toBe(200);
        expect(response.headers.get("content-type")).toBe("text/csv; charset=utf-8");
        expect(response.headers.get("content-disposition")).toMatch(
          /^attachment; filename="sotto-newsletter-\d{4}-\d{2}-\d{2}\.csv"$/,
        );
        expect(response.headers.get("cache-control")).toBe("private, no-store");

        const body = await response.text();
        const lines = body.replace(/^\uFEFF/, "").split("\r\n");
        expect(lines[0]).toBe("email,status,source,subscribed_at,unsubscribed_at");
        const emails = lines.slice(1, -1).map((line) => line.split(",")[0]);
        expect(emails).toEqual([fixture.email("ana"), fixture.email("cy")]);
        expect(lines.at(-1)).toBe("");
      });

      it("gives a customer and a visitor without a session a bare 404, never the list", async () => {
        for (const send of [asCustomer, signedOut]) {
          const response = await send(() => exportSubscribers(request(`q=${encodeURIComponent(domain())}`)));
          expect(response.status).toBe(404);
          expect(response.headers.get("content-type")).toBe("text/plain; charset=utf-8");
          expect(response.headers.get("content-disposition")).toBeNull();
          expect(await response.text()).toBe("Not found");
        }
      });
    });
  });

  // ───────────────────────────── CSV ─────────────────────────────

  describe("CSV fields", () => {
    it("leaves plain values alone", () => {
      expect(toCsvField("ana@example.com")).toBe("ana@example.com");
      expect(toCsvField("2026-12-07T21:00:00.000Z")).toBe("2026-12-07T21:00:00.000Z");
      expect(toCsvField("")).toBe("");
    });

    it("quotes commas, quotes and line breaks, and doubles the quotes", () => {
      expect(toCsvField("a,b")).toBe('"a,b"');
      expect(toCsvField('say "hi"')).toBe('"say ""hi"""');
      expect(toCsvField("one\ntwo")).toBe('"one\ntwo"');
      expect(toCsvField("one\r\ntwo")).toBe('"one\r\ntwo"');
    });

    it("keeps a spreadsheet from running a cell as a formula", () => {
      expect(toCsvField("=SUM(A1:A9)")).toBe("'=SUM(A1:A9)");
      expect(toCsvField("+45@example.com")).toBe("'+45@example.com");
      expect(toCsvField("-ana@example.com")).toBe("'-ana@example.com");
      expect(toCsvField("@cmd")).toBe("'@cmd");
      expect(toCsvField("\tana")).toBe("'\tana");
      expect(toCsvField('=HYPERLINK("http://x.example","y")')).toBe(`"'=HYPERLINK(""http://x.example"",""y"")"`);
    });

    it("writes a BOM, a header, one CRLF row per subscriber and empty cells for missing values", () => {
      const rows: AdminSubscriberRow[] = [
        {
          id: "a",
          email: "ana@example.com",
          source: "footer",
          unsubscribedAt: null,
          createdAt: "2026-12-01T10:00:00.000Z",
        },
        {
          id: "b",
          email: "+ben@example.com",
          source: null,
          unsubscribedAt: "2026-12-05T08:30:00.000Z",
          createdAt: "2026-11-02T09:00:00.000Z",
        },
      ];
      expect(formatSubscribersCsv(rows)).toBe(
        "\uFEFFemail,status,source,subscribed_at,unsubscribed_at\r\n" +
          "ana@example.com,subscribed,footer,2026-12-01T10:00:00.000Z,\r\n" +
          "'+ben@example.com,unsubscribed,,2026-11-02T09:00:00.000Z,2026-12-05T08:30:00.000Z\r\n",
      );
      expect(formatSubscribersCsv([])).toBe("\uFEFFemail,status,source,subscribed_at,unsubscribed_at\r\n");
    });
  });
});
