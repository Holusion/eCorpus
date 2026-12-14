// Seeds the demo data the screenshots show: users, groups, tags (collections) and scene access.
// Idempotent: run it as many times as needed. Scenes themselves are imported beforehand (see README.md).
//
//   ECORPUS_URL=http://localhost:8100 ECORPUS_USER=alice ECORPUS_PASSWORD=… node seed.mjs
import { login, api } from "./lib.mjs";

const users = [
  // username, level, email. Passwords are throwaway: these accounts only exist on the docs server.
  ["bob", "create", "bob@example.com"],
  ["chloe", "create", "chloe@example.com"],
  ["david", "use", "david@example.com"],
  ["emma", "manage", "emma@example.com"],
];

const groups = {
  "Musée": ["bob", "chloe"],
  "Étudiants": ["david"],
};

/** scene → tags. Tags make the collections of the home and collections pages. */
const tags = {
  "Calice_8K": ["Orfèvrerie"],
  "Cote_8K": ["Orfèvrerie"],
  "croix-clairmarais": ["Orfèvrerie", "Croix"],
  "croix-reliquaire": ["Orfèvrerie", "Croix"],
  "Pied_croix_dome": ["Orfèvrerie", "Croix"],
  "pyxide-pediculee": ["Orfèvrerie"],
  "Breviaire_8K": ["Manuscrits"],
  "02_Inrap_Biface Acheuleen": ["Préhistoire"],
  "Nu_au_fardeau_CSAKY": ["Sculpture"],
  "Monument_aux_masques": ["Sculpture"],
};

/** scene → access. The rest keep the defaults: public none, default read. */
const access = {
  "Calice_8K": { public_access: "read" },
  "croix-reliquaire": { public_access: "read" },
  "02_Inrap_Biface Acheuleen": { public_access: "read" },
  "Nu_au_fardeau_CSAKY": { public_access: "read" },
  "Breviaire_8K": { default_access: "none" },
  "Monument_aux_masques": { public_access: "read" },
  "pyxide-pediculee": { default_access: "none" },
};
const grants = {
  "croix-clairmarais": [{ groupName: "Musée", access: "write" }, { username: "emma", access: "read" }],
  "Pied_croix_dome": [{ groupName: "Musée", access: "write" }],
  "Breviaire_8K": [{ username: "bob", access: "read" }, { groupName: "Étudiants", access: "read" }],
};

const session = await login();

for (const [username, level, email] of users) {
  const r = await api(session, "POST", "/users", { username, level, email, password: `docs-${username}-2026` }, { ok: [201, 409] });
  console.log("user", username, r.status === 409 ? "exists" : "created");
}

const existing = (await (await api(session, "GET", "/groups")).json()).map(g => g.groupName ?? g.name);
for (const [groupName, members] of Object.entries(groups)) {
  if (!existing.includes(groupName)) await api(session, "POST", "/groups", { groupName });
  for (const m of members) await api(session, "PUT", `/groups/${encodeURIComponent(groupName)}/${encodeURIComponent(m)}`, undefined, { ok: [200, 201, 204, 409] });
  console.log("group", groupName, members.join(", "));
}

for (const [scene, t] of Object.entries(tags)) {
  await api(session, "PATCH", `/scenes/${encodeURIComponent(scene)}`, { tags: t, ...(access[scene] ?? {}) });
}
for (const [scene, a] of Object.entries(access)) {
  if (!tags[scene]) await api(session, "PATCH", `/scenes/${encodeURIComponent(scene)}`, a);
}
for (const [scene, g] of Object.entries(grants)) {
  await api(session, "PATCH", `/auth/access/${encodeURIComponent(scene)}`, g);
}
console.log("tags, access and grants set");
