// node --no-warnings --test tools/venue-history/group-contacts.test.mjs
import assert from "node:assert/strict";
import { test } from "node:test";

import { groupVenueContacts } from "../../src/lib/venue-history/domain.ts";

const contact = (over) => ({
  id: Math.random().toString(36).slice(2),
  venueId: "v",
  kind: "venue",
  name: "",
  title: "",
  company: "",
  phone: "",
  email: "",
  notes: "",
  source: "test",
  lastSeen: "2024-01-01",
  dates: [],
  ...over,
});

test("promoters first, venue numbers next, people by date", () => {
  const promoter = contact({ kind: "promoter", name: "Pat", lastSeen: "2025-02-23", dates: ["2025-02-23", "2023-05-01"] });
  const boxOffice = contact({ title: "Box Office", phone: "555-0100" });
  const hospitality = contact({ name: "Hal", title: "Hospitality Manager", dates: ["2025-02-23"], lastSeen: "2025-02-23" });
  const catering = contact({ kind: "catering", name: "Cat", dates: ["2025-02-23", "2023-05-01"], lastSeen: "2025-02-23" });
  const g = groupVenueContacts([hospitality, boxOffice, catering, promoter]);
  assert.deepEqual(g.promoters, [promoter]);
  assert.deepEqual(g.venue, [boxOffice]);
  assert.deepEqual(g.byDate.map((d) => d.date), ["2025-02-23", "2023-05-01"]);
  assert.deepEqual(g.byDate[0].contacts.map((c) => c.name), ["Cat", "Hal"]);
  assert.deepEqual(g.byDate[1].contacts.map((c) => c.name), ["Cat"]);
});

test("a contact without a dates list falls back to lastSeen", () => {
  const g = groupVenueContacts([contact({ name: "Old", title: "Production Manager", lastSeen: "2019-07-04" })]);
  assert.deepEqual(g.byDate.map((d) => d.date), ["2019-07-04"]);
});
