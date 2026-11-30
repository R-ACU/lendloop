/**
 * Demo data (dev only). Every function refuses unless the deployment has ALLOW_SEED=true:
 *   npx convex env set ALLOW_SEED true
 *   npm run seed                  uploads the photos in seed/photos and runs seed:run with their ids
 *   npx convex run seed:run       same data without photos
 *   npx convex run seed:attachMe  after your first sign-in: you take over Alex's tools and loans
 *   npx convex run seed:reset     removes seeded data and their files
 *
 * Live demo: with DEMO_RESET=true (and ALLOW_SEED=true) the daily cron `demo reset` (crons.ts)
 * runs seed:nightly: it clears and reseeds the board with the photos `npm run seed` uploaded and
 * hands the personas back to the demo accounts in DEMO_ACCOUNTS ("alex=<email>,sam=<email>").
 *
 * All people, tools and e-mail addresses are invented. Dates are relative to today, so the
 * board always has active, upcoming and overdue loans. Seed neighbours have no Clerk account
 * (token `seed|<name>` can never match a Clerk issuer) and seeding sends no webhooks.
 */
import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { internalMutation, type MutationCtx } from "./_generated/server";
import { addDays, todayIso } from "./lib/dates";
import { fail } from "./lib/errors";
import { isSeedPhoto } from "./lib/files";
import type { Accent, Area, Category, Condition, Handover, LoanStatus } from "./lib/validators";
import { NEIGHBOURHOOD } from "./users";

const SEED_PREFIX = "seed|";
const DAY = 86_400_000;

function guard() {
  if (process.env.ALLOW_SEED !== "true") {
    fail("FORBIDDEN", "Seeding is disabled. Set ALLOW_SEED=true on this (dev) deployment first.");
  }
}

type Person = { key: string; firstName: string; trusted: boolean; accent: Accent; area: Area; bio?: string; cover?: string; joinedDaysAgo: number };

const PEOPLE: Person[] = [
  { key: "alex", firstName: "Alex", trusted: false, accent: "teal", area: "old_town", bio: "Weekend woodworker. Ask me about the saw.", cover: "garage", joinedDaysAgo: 420 },
  { key: "maya", firstName: "Maya", trusted: true, accent: "green", area: "hibiscus_row", bio: "Garden, camping, big dinners. Happy to lend.", cover: "garden", joinedDaysAgo: 700 },
  { key: "jonas", firstName: "Jonas", trusted: false, accent: "blue", area: "north_palms", bio: "Fixing bikes and shelves on Sundays.", cover: "lawn", joinedDaysAgo: 300 },
  { key: "priya", firstName: "Priya", trusted: true, accent: "violet", area: "lake_loop", bio: "Hosting the street party every spring.", cover: "party", joinedDaysAgo: 650 },
  { key: "tom", firstName: "Tom", trusted: true, accent: "indigo", area: "canal_side", bio: "Two left hands, one pressure washer.", cover: "driveway", joinedDaysAgo: 600 },
  { key: "lea", firstName: "Lea", trusted: false, accent: "teal", area: "bayview", bio: "New to Palmetto Park, borrowing my way in.", cover: "leaves", joinedDaysAgo: 120 },
  { key: "sam", firstName: "Sam", trusted: false, accent: "blue", area: "canal_side", bio: "Movie nights on the lanai.", cover: "palms", joinedDaysAgo: 200 },
  // Joined two days ago, no photo and nothing listed yet: what a newcomer looks like.
  { key: "noor", firstName: "Noor", trusted: false, accent: "green", area: "lake_loop", bio: "Just moved in. Plants, bikes and board games.", joinedDaysAgo: 2 },
];

/** `listedDaysAgo`: after the owner joined and before the first request for it (seed test). */
type ToolSeed = { key: string; owner: string; name: string; category: Category; condition: Condition; description: string; photos: string[]; listedDaysAgo: number };

const TOOLS: ToolSeed[] = [
  { key: "tent", owner: "maya", name: "4-person tent", category: "camping_outdoor", condition: "good", description: "Sleeps four, two doors, up in ten minutes. Dried and packed after every trip.", photos: ["camping-tent", "camping-tent-2"], listedDaysAgo: 96 },
  { key: "drill", owner: "maya", name: "Cordless drill", category: "power_tools", condition: "good", description: "18 V drill driver with two batteries and a 30-piece bit set.", photos: ["cordless-drill"], listedDaysAgo: 150 },
  { key: "mixer", owner: "maya", name: "Stand mixer", category: "kitchen", condition: "like_new", description: "4.8 L tilt-head mixer with whisk, dough hook and flat beater.", photos: ["stand-mixer"], listedDaysAgo: 61 },
  { key: "stove", owner: "maya", name: "Camping stove", category: "camping_outdoor", condition: "good", description: "Single-burner gas stove with carry case. Cartridges not included.", photos: ["camping-stove"], listedDaysAgo: 40 },
  { key: "socket", owner: "jonas", name: "Socket set", category: "hand_tools", condition: "good", description: "Metric sockets, ratchet and extension in a sturdy case. 40 pieces.", photos: ["socket-set"], listedDaysAgo: 75 },
  { key: "hedge", owner: "jonas", name: "Hedge trimmer", category: "garden", condition: "like_new", description: "Cordless 36 V trimmer, 55 cm blade. Charged and ready.", photos: ["hedge-trimmer", "hedge-trimmer-2"], listedDaysAgo: 9 },
  { key: "washer", owner: "tom", name: "Pressure washer", category: "cleaning", condition: "good", description: "130 bar with patio cleaner and an 8 m hose.", photos: ["pressure-washer", "pressure-washer-2"], listedDaysAgo: 88 },
  { key: "blower", owner: "tom", name: "Leaf blower", category: "garden", condition: "fair", description: "Backpack blower for palm fronds and driveway sand. Ear defenders included.", photos: ["leaf-blower"], listedDaysAgo: 33 },
  { key: "carpet", owner: "lea", name: "Carpet cleaner", category: "cleaning", condition: "fair", description: "Spray-and-suck cleaner for carpets and sofas. Shampoo for one room.", photos: ["carpet-cleaner"], listedDaysAgo: 47 },
  { key: "party", owner: "priya", name: "Party tent", category: "party_events", condition: "good", description: "3 x 6 m gazebo with side walls. Four people to set up.", photos: ["party-tent", "party-tent-2"], listedDaysAgo: 130 },
  { key: "projector", owner: "sam", name: "Projector", category: "electronics", condition: "good", description: "Full HD projector with HDMI cable and a pull-down screen.", photos: ["projector"], listedDaysAgo: 64 },
  { key: "saw", owner: "alex", name: "Circular saw", category: "power_tools", condition: "fair", description: "165 mm blade, fresh last month. Guide rail included.", photos: ["circular-saw"], listedDaysAgo: 110 },
  { key: "ladder", owner: "alex", name: "Extension ladder", category: "ladders_access", condition: "worn", description: "3-part aluminium ladder, reaches 7.8 m. Two people to carry.", photos: ["extension-ladder", "extension-ladder-2"], listedDaysAgo: 200 },
  { key: "pasta", owner: "alex", name: "Pasta machine", category: "kitchen", condition: "good", description: "Hand-crank roller with two cutters and a table clamp.", photos: ["pasta-machine"], listedDaysAgo: 27 },
  { key: "barrow", owner: "alex", name: "Wheelbarrow", category: "garden", condition: "fair", description: "Steel tub, 90 litres, new tyre.", photos: ["wheelbarrow"], listedDaysAgo: 54 },
  { key: "truck", owner: "alex", name: "Hand truck", category: "moving_transport", condition: "like_new", description: "Folding hand truck, 150 kg. Pneumatic wheels for stairs.", photos: ["hand-truck"], listedDaysAgo: 13 },
  { key: "paddle", owner: "lea", name: "Paddleboard", category: "sports", condition: "good", description: "Inflatable 3.2 m board with pump, paddle and leash. Fits in a hatchback.", photos: ["paddleboard"], listedDaysAgo: 1 },
  { key: "trailer", owner: "lea", name: "Kids bike trailer", category: "kids_baby", condition: "like_new", description: "Two-seat trailer with rain cover. Hitch fits most bikes.", photos: ["kids-bike-trailer"], listedDaysAgo: 19 },
];

/** Offsets in days relative to today. `reminders` = days ago a reminder was sent. */
type LoanSeed = {
  tool: string;
  borrower: string;
  start: number;
  end: number;
  status: LoanStatus;
  requestedDaysAgo: number;
  note?: string;
  reminders?: number[];
  failedFirstDelivery?: boolean;
  /** Where the owner said they'd hand it over (approved loans only; ended loans have none). */
  handover?: Handover;
  /** Returned loans: days ago the owner marked it returned (default: half a day after the end). */
  returnedDaysAgo?: number;
};

const LOANS: LoanSeed[] = [
  { tool: "tent", borrower: "tom", start: -3, end: 3, status: "approved", requestedDaysAgo: 9, note: "Weekend at the lake with the kids.", handover: { note: "Lake Loop park entrance, by the big oak.", time: "Fri after 6 pm" } },
  { tool: "tent", borrower: "lea", start: 14, end: 16, status: "approved", requestedDaysAgo: 2, handover: { note: "Yellow door behind the hibiscus hedge, ring twice.", time: "Sat 9 to 11" } },
  { tool: "drill", borrower: "alex", start: -2, end: 5, status: "approved", requestedDaysAgo: 4, note: "Putting up shelves in the hallway.", handover: { note: "Library on Main St, by the bike racks", time: "Sat 10 to 12" } },
  { tool: "mixer", borrower: "priya", start: -30, end: -27, status: "returned", requestedDaysAgo: 34 },
  { tool: "stove", borrower: "lea", start: -6, end: -1, status: "approved", requestedDaysAgo: 10, handover: { note: "Old Town café patio, corner table." } },
  { tool: "socket", borrower: "tom", start: -20, end: -18, status: "returned", requestedDaysAgo: 22 },
  { tool: "hedge", borrower: "sam", start: 2, end: 4, status: "pending", requestedDaysAgo: 0, note: "The front hedge has gone wild." },
  { tool: "washer", borrower: "lea", start: -12, end: -11, status: "declined", requestedDaysAgo: 14 },
  // Sam, the borrower persona of the live demo: came back late once (reminder), waits for a neighbour who is
  // late with Sam's projector, borrows from Alex. Nothing overdue as borrower, so My requests leads with the pickup.
  { tool: "washer", borrower: "sam", start: -8, end: -4, status: "returned", requestedDaysAgo: 11, note: "Patio before the barbecue.", reminders: [3], returnedDaysAgo: 3 },
  { tool: "projector", borrower: "jonas", start: -6, end: -2, status: "approved", requestedDaysAgo: 8, note: "Watching the match in the garage.", reminders: [1, 0] },
  { tool: "barrow", borrower: "sam", start: -1, end: 3, status: "approved", requestedDaysAgo: 3, note: "Moving soil for the new raised beds.", handover: { note: "Old Town community garden, back gate", time: "Fri after 5 pm" } },
  { tool: "projector", borrower: "priya", start: 4, end: 5, status: "pending", requestedDaysAgo: 0, note: "Outdoor movie for the street party." },
  { tool: "blower", borrower: "priya", start: 1, end: 3, status: "pending", requestedDaysAgo: 1, failedFirstDelivery: true },
  { tool: "carpet", borrower: "jonas", start: -8, end: -7, status: "cancelled", requestedDaysAgo: 11 },
  { tool: "projector", borrower: "maya", start: -15, end: -14, status: "returned", requestedDaysAgo: 18 },
  { tool: "saw", borrower: "priya", start: -7, end: -2, status: "approved", requestedDaysAgo: 12, reminders: [1, 0] },
  { tool: "ladder", borrower: "jonas", start: -1, end: 4, status: "approved", requestedDaysAgo: 5, handover: { note: "Side gate, the ladder leans on the shed.", time: "Mon after 5 pm" } },
  { tool: "pasta", borrower: "maya", start: 3, end: 5, status: "pending", requestedDaysAgo: 0, note: "Ravioli night for eight." },
  { tool: "barrow", borrower: "tom", start: 5, end: 6, status: "pending", requestedDaysAgo: 1 },
  { tool: "truck", borrower: "lea", start: 6, end: 7, status: "pending", requestedDaysAgo: 0, note: "Moving a sofa to the lanai." },
  { tool: "ladder", borrower: "sam", start: 9, end: 10, status: "pending", requestedDaysAgo: 1, note: "Gutters, before the rain." },
  { tool: "party", borrower: "alex", start: -40, end: -38, status: "returned", requestedDaysAgo: 45 },
];

const EVENT_FOR: Record<LoanStatus, string[]> = {
  pending: ["loan.requested"],
  approved: ["loan.requested", "loan.approved"],
  declined: ["loan.requested", "loan.declined"],
  cancelled: ["loan.requested", "loan.cancelled"],
  returned: ["loan.requested", "loan.approved", "loan.returned"],
};

function photo(photos: Record<string, Id<"_storage">> | undefined, key: string): Id<"_storage"> | undefined {
  return photos?.[key];
}

async function claim(ctx: MutationCtx, storageId: Id<"_storage"> | undefined, ownerId: Id<"users">, usage: string) {
  if (storageId) await ctx.db.insert("files", { storageId, ownerId, usage });
}

/** Short-lived upload URLs for the seed script (scripts/seed.ts). */
export const uploadUrls = internalMutation({
  args: { count: v.number() },
  handler: async (ctx, { count }) => {
    guard();
    if (count < 1 || count > 100) fail("INVALID", "count must be 1 to 100");
    const urls: string[] = [];
    for (let i = 0; i < count; i++) urls.push(await ctx.storage.generateUploadUrl());
    return urls;
  },
});

export const run = internalMutation({
  args: { photos: v.optional(v.record(v.string(), v.id("_storage"))) },
  handler: async (ctx, { photos }) => {
    guard();
    const existing = await ctx.db.query("users").withIndex("by_token", (q) => q.eq("tokenIdentifier", `${SEED_PREFIX}maya`)).unique();
    if (existing) fail("CONFLICT", "Already seeded. Run seed:reset first.");
    if (photos) await rememberSeedPhotos(ctx, photos);
    return await seedData(ctx, photos);
  },
});

/** Keeps the uploaded photo ids for the nightly reset; photos of an older upload are deleted. */
async function rememberSeedPhotos(ctx: MutationCtx, photos: Record<string, Id<"_storage">>) {
  const keep = new Set<string>(Object.values(photos));
  for (const row of await ctx.db.query("seedPhotos").collect()) {
    await ctx.db.delete(row._id);
    if (!keep.has(row.storageId) && (await ctx.db.system.get(row.storageId))) await ctx.storage.delete(row.storageId);
  }
  for (const [key, storageId] of Object.entries(photos)) await ctx.db.insert("seedPhotos", { key, storageId });
}

async function loadSeedPhotos(ctx: MutationCtx): Promise<Record<string, Id<"_storage">> | undefined> {
  const photos: Record<string, Id<"_storage">> = {};
  for (const row of await ctx.db.query("seedPhotos").collect()) {
    if (await ctx.db.system.get(row.storageId)) photos[row.key] = row.storageId;
  }
  return Object.keys(photos).length > 0 ? photos : undefined;
}

/** The demo neighbourhood: people, tools, loans in every state and their automation history. */
async function seedData(ctx: MutationCtx, photos: Record<string, Id<"_storage">> | undefined) {
  const now = Date.now();
  const today = todayIso(now);
  const users = new Map<string, Id<"users">>();
  for (const person of PEOPLE) {
    const id = await ctx.db.insert("users", {
      tokenIdentifier: `${SEED_PREFIX}${person.key}`,
      firstName: person.firstName,
      email: `${person.key}@lendloop.example`,
      role: "user",
      trustedLender: person.trusted,
      bio: person.bio,
      accent: person.accent,
      neighbourhood: NEIGHBOURHOOD,
      area: person.area,
      onboardedAt: now - person.joinedDaysAgo * DAY,
      avatarId: photo(photos, `people/${person.key}`),
      coverId: person.cover ? photo(photos, `covers/${person.cover}`) : undefined,
    });
    await claim(ctx, photo(photos, `people/${person.key}`), id, "avatar");
    if (person.cover) await claim(ctx, photo(photos, `covers/${person.cover}`), id, "cover");
    users.set(person.key, id);
  }

  const tools = new Map<string, Doc<"tools">>();
  for (const seed of TOOLS) {
    const ownerId = users.get(seed.owner)!;
    const photoIds = seed.photos.map((p) => photo(photos, `items/${p}`)).filter((id): id is Id<"_storage"> => !!id);
    const toolId = await ctx.db.insert("tools", {
      ownerId,
      name: seed.name,
      category: seed.category,
      condition: seed.condition,
      description: seed.description,
      photoIds,
      listedAt: now - seed.listedDaysAgo * DAY - ((tools.size * 5) % 11) * 3_600_000,
    });
    for (const id of photoIds) await claim(ctx, id, ownerId, `tool:${toolId}`);
    tools.set(seed.key, (await ctx.db.get(toolId))!);
  }

  let loanCount = 0;
  let eventCount = 0;
  for (const seed of LOANS) {
    const tool = tools.get(seed.tool)!;
    const requestedAt = now - seed.requestedDaysAgo * DAY - 3 * 3_600_000;
    const decidedAt = seed.status === "pending" ? undefined : requestedAt + 5 * 3_600_000;
    const returnedAt =
      seed.status !== "returned"
        ? undefined
        : seed.returnedDaysAgo !== undefined
          ? now - seed.returnedDaysAgo * DAY + 5 * 3_600_000
          : now + (seed.end + 1) * DAY - DAY / 2;
    const loanId = await ctx.db.insert("loans", {
      toolId: tool._id,
      ownerId: tool.ownerId,
      borrowerId: users.get(seed.borrower)!,
      startDate: addDays(today, seed.start),
      endDate: addDays(today, seed.end),
      note: seed.note,
      status: seed.status,
      requestedAt,
      decidedAt,
      returnedAt,
      handover: seed.status === "approved" ? seed.handover : undefined,
    });
    loanCount++;

    // Automation history as n8n would have written it back.
    for (const [index, type] of EVENT_FOR[seed.status].entries()) {
      const at = (type === "loan.requested" ? requestedAt : type === "loan.returned" ? returnedAt! : decidedAt!) + 60_000;
      const eventId = crypto.randomUUID();
      if (index === 0 && seed.failedFirstDelivery) {
        await ctx.db.insert("automationEvents", {
          loanId, kind: "delivery_failed", status: "retried", idempotencyKey: `delivery:${eventId}:1`,
          attempt: 1, createdAt: at, detail: "HTTP 503",
        });
        eventCount++;
      }
      await ctx.db.insert("automationEvents", {
        loanId, kind: "request_notification", status: "sent", idempotencyKey: `notify:${eventId}`,
        attempt: index === 0 && seed.failedFirstDelivery ? 2 : 1,
        createdAt: index === 0 && seed.failedFirstDelivery ? at + 60_000 : at, detail: type,
      });
      eventCount++;
    }
    for (const daysAgo of seed.reminders ?? []) {
      const reminderDate = addDays(today, -daysAgo);
      await ctx.db.insert("automationEvents", {
        loanId, kind: "overdue_reminder", status: "sent", idempotencyKey: `reminder:${loanId}:${reminderDate}`,
        attempt: 1, createdAt: now - daysAgo * DAY - (daysAgo === 0 ? 0 : 3_600_000), detail: reminderDate,
      });
      eventCount++;
    }
  }
  return { users: users.size, tools: tools.size, loans: loanCount, automationEvents: eventCount, photos: Object.keys(photos ?? {}).length };
}

/**
 * Hands a demo persona (default "Alex") to a real account: you take over that persona's tools,
 * loans and, where your profile is empty, bio, avatar and cover. Run once after your first
 * sign-in. The e2e setup also hands "Sam" to a second test account, so both sides of a loan can
 * be signed in.
 */
export const attachMe = internalMutation({
  args: { email: v.optional(v.string()), persona: v.optional(v.string()) },
  handler: async (ctx, { email, persona = "alex" }) => {
    guard();
    const person = PEOPLE.find((p) => p.key === persona);
    if (!person) fail("INVALID", `Unknown persona: ${persona.slice(0, 20)}`);
    const seedUser = await ctx.db.query("users").withIndex("by_token", (q) => q.eq("tokenIdentifier", `${SEED_PREFIX}${person.key}`)).unique();
    if (!seedUser) fail("NOT_FOUND", `Nothing to attach: run seed:run first (or ${person.firstName} was already attached).`);

    let me: Doc<"users"> | null = null;
    if (email) {
      me = await ctx.db.query("users").withIndex("by_email", (q) => q.eq("email", email.trim())).first();
    } else {
      const users = await ctx.db.query("users").order("desc").collect();
      me = users.find((u) => !u.tokenIdentifier.startsWith(SEED_PREFIX)) ?? null;
    }
    if (!me || me.tokenIdentifier.startsWith(SEED_PREFIX)) fail("NOT_FOUND", "No signed-in account found. Sign in once in the app first.");
    return await attachPersona(ctx, me, seedUser);
  },
});

async function attachPersona(ctx: MutationCtx, me: Doc<"users">, seedUser: Doc<"users">) {
  let tools = 0;
  for (const tool of await ctx.db.query("tools").withIndex("by_owner", (q) => q.eq("ownerId", seedUser._id)).collect()) {
    await ctx.db.patch(tool._id, { ownerId: me._id });
    tools++;
  }
  let loans = 0;
  for (const loan of await ctx.db.query("loans").withIndex("by_owner", (q) => q.eq("ownerId", seedUser._id)).collect()) {
    await ctx.db.patch(loan._id, { ownerId: me._id });
    loans++;
  }
  for (const loan of await ctx.db.query("loans").withIndex("by_borrower", (q) => q.eq("borrowerId", seedUser._id)).collect()) {
    await ctx.db.patch(loan._id, { borrowerId: me._id });
    loans++;
  }
  for (const file of await ctx.db.query("files").collect()) {
    if (file.ownerId === seedUser._id) await ctx.db.patch(file._id, { ownerId: me._id });
  }
  // Your own avatar and cover win; the persona's copies are then not needed any more.
  const unusedAvatar = me.avatarId ? seedUser.avatarId : undefined;
  const unusedCover = me.coverId ? seedUser.coverId : undefined;
  await ctx.db.patch(me._id, {
    bio: me.bio ?? seedUser.bio,
    area: me.area ?? seedUser.area,
    // The persona's join date, so a reset does not show the demo accounts as "joined just now".
    onboardedAt: me.onboardedAt ?? seedUser.onboardedAt ?? Date.now(),
    avatarId: me.avatarId ?? seedUser.avatarId,
    coverId: me.coverId ?? seedUser.coverId,
  });
  await ctx.db.delete(seedUser._id);
  for (const id of [unusedAvatar, unusedCover]) {
    if (!id) continue;
    const claimRow = await ctx.db.query("files").withIndex("by_storage", (q) => q.eq("storageId", id)).unique();
    if (claimRow) await ctx.db.delete(claimRow._id);
    if (!(await isSeedPhoto(ctx, id))) await ctx.storage.delete(id);
  }
  return { userId: me._id, tools, loans };
}

/**
 * Clears `onboardedAt` of one real account so the first-run flow shows again (e2e, demos).
 * Dev only, like every seed function.
 */
export const resetOnboarding = internalMutation({
  args: { email: v.string() },
  handler: async (ctx, { email }) => {
    guard();
    const me = await ctx.db.query("users").withIndex("by_email", (q) => q.eq("email", email.trim())).first();
    if (!me || me.tokenIdentifier.startsWith(SEED_PREFIX)) fail("NOT_FOUND", "No signed-in account with that e-mail.");
    await ctx.db.patch(me._id, { onboardedAt: undefined });
    return { userId: me._id };
  },
});

/** Removes seeded neighbours and every tool, loan, delivery and event (dev only). Real accounts stay. */
export const reset = internalMutation({
  args: {},
  handler: async (ctx) => {
    guard();
    return await clearData(ctx, { keepSeedPhotos: false });
  },
});

/**
 * Clears the board. `keepSeedPhotos` (nightly reset): the uploaded seed photos stay in storage
 * and only lose their claims; otherwise they are deleted with everything else.
 */
async function clearData(ctx: MutationCtx, { keepSeedPhotos }: { keepSeedPhotos: boolean }) {
  const counts: Record<string, number> = {};
  for (const table of ["loans", "outbox", "automationEvents", "auditLog", "rateLimits"] as const) {
    const rows = await ctx.db.query(table).collect();
    for (const row of rows) await ctx.db.delete(row._id);
    counts[table] = rows.length;
  }
  const tools = await ctx.db.query("tools").collect();
  for (const tool of tools) await ctx.db.delete(tool._id);
  counts.tools = tools.length;

  const seedUsers = (await ctx.db.query("users").collect()).filter((u) => u.tokenIdentifier.startsWith(SEED_PREFIX));
  const seedIds = new Set<string>(seedUsers.map((u) => u._id));
  for (const user of seedUsers) await ctx.db.delete(user._id);
  counts.seedUsers = seedUsers.length;

  const seedPhotoIds = new Set<Id<"_storage">>();
  for (const row of await ctx.db.query("seedPhotos").collect()) {
    seedPhotoIds.add(row.storageId);
    if (!keepSeedPhotos) await ctx.db.delete(row._id);
  }

  let files = 0;
  for (const file of await ctx.db.query("files").collect()) {
    const seedPhoto = seedPhotoIds.has(file.storageId);
    if (file.usage.startsWith("tool:") || seedIds.has(file.ownerId) || seedPhoto) {
      await ctx.db.delete(file._id);
      if (keepSeedPhotos && seedPhoto) continue;
      if (await ctx.db.system.get(file.storageId)) await ctx.storage.delete(file.storageId);
      files++;
    }
  }
  if (!keepSeedPhotos) {
    // Seed photos that had no claim any more (an attached persona's spare avatar, say).
    for (const id of seedPhotoIds) {
      if (await ctx.db.system.get(id)) await ctx.storage.delete(id);
    }
  }
  counts.files = files;
  return counts;
}

/** Demo accounts of the live demo, from DEMO_ACCOUNTS ("alex=<email>,sam=<email>"). */
function demoAccounts(): Array<{ person: Person; email: string }> {
  const accounts: Array<{ person: Person; email: string }> = [];
  for (const entry of (process.env.DEMO_ACCOUNTS ?? "").split(",")) {
    const [key, email] = entry.split("=").map((part) => part.trim().toLowerCase());
    const person = PEOPLE.find((p) => p.key === key);
    if (person && email) accounts.push({ person, email });
  }
  return accounts;
}

/**
 * Nightly reset of the public live demo (cron `demo reset` in crons.ts). Does nothing unless the
 * deployment has DEMO_RESET=true and ALLOW_SEED=true. Clears the board, reseeds it with the stored
 * seed photos and gives each demo account in DEMO_ACCOUNTS its persona back: name, accent and trust
 * as seeded, bio, block and photos from the persona, the day's tools and loans. What a visitor
 * changed on a demo account (own photos included) is gone. Roles stay as they are (admin:grantAdmin).
 */
export const nightly = internalMutation({
  args: {},
  handler: async (ctx) => {
    if (process.env.DEMO_RESET !== "true" || process.env.ALLOW_SEED !== "true") {
      return { skipped: "DEMO_RESET and ALLOW_SEED are not both true on this deployment" };
    }
    const photos = await loadSeedPhotos(ctx);
    const cleared = await clearData(ctx, { keepSeedPhotos: true });
    const seeded = await seedData(ctx, photos);
    const attached: Record<string, boolean> = {};
    for (const { person, email } of demoAccounts()) {
      const accounts = await ctx.db.query("users").withIndex("by_email", (q) => q.eq("email", email)).collect();
      const me = accounts.find((u) => !u.tokenIdentifier.startsWith(SEED_PREFIX));
      const seedUser = await ctx.db.query("users").withIndex("by_token", (q) => q.eq("tokenIdentifier", `${SEED_PREFIX}${person.key}`)).unique();
      if (!me || !seedUser) {
        attached[person.key] = false;
        continue;
      }
      // Whatever a visitor uploaded to the demo account goes; seed photos only lose the claim.
      for (const file of await ctx.db.query("files").collect()) {
        if (file.ownerId !== me._id) continue;
        await ctx.db.delete(file._id);
        if (!(await isSeedPhoto(ctx, file.storageId)) && (await ctx.db.system.get(file.storageId))) await ctx.storage.delete(file.storageId);
      }
      for (const id of [me.avatarId, me.coverId]) {
        if (id && !(await isSeedPhoto(ctx, id)) && (await ctx.db.system.get(id))) await ctx.storage.delete(id);
      }
      await ctx.db.patch(me._id, {
        firstName: person.firstName,
        accent: person.accent,
        trustedLender: person.trusted,
        bio: undefined,
        area: undefined,
        avatarId: undefined,
        coverId: undefined,
        onboardedAt: undefined,
      });
      await attachPersona(ctx, (await ctx.db.get(me._id))!, seedUser);
      attached[person.key] = true;
    }
    return { ...seeded, cleared, attached };
  },
});
