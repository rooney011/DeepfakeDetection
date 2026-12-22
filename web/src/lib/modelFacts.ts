// What each model can do, measured on our own data (CLAUDE.md sections 8 and 9, "Measured again on 23 December
// 2026"). The dashboard and /models both read these, so the two pages cannot disagree. Change them here, and only
// from a new measurement, when a model is re-tuned. Never put a target here as a result: targets are in TARGETS.

/** The photo model, re-tuned by Vishal on 23 Dec 2026: 5,144 photos, tested on 1,544 unseen ones (one split). */
export const PHOTO_MODEL = {
  measured: "23 Dec 2026",
  photos: "5,144",
  unseen: "1,544",
  rows: [
    { name: "Original photos", tuned: 95, open: 75, realCalledAi: 6 },
    { name: "Light compression", tuned: 96, open: 76, realCalledAi: 5 },
    { name: "Heavy compression", tuned: 86, open: 57, realCalledAi: 17 },
  ],
  limits: [
    "Everyday scenes, not faces.",
    "Compression was simulated. Expect lower numbers on real-world files.",
    "6% of real photos are called AI-made, above our 3% target.",
    "It finds photos made fully by AI. It is not a face-swap detector.",
  ],
} as const;

/** The voice model's mapping, fitted on our own voices and AI copies of them on 23 Dec 2026. */
export const VOICE_MODEL = {
  fitted: "23 Dec 2026",
  fitClips: 186,
  teamClips: 29,
  teamRight: 86,
  fakesCaught: 69,
  publicClips: 96,
  publicRight: 97,
  limits: [
    "Two new clips on 23 Dec, one real and one AI-made, were not told apart.",
    "Research use only. Clips must be 2 to 60 seconds long.",
  ],
} as const;

/** The face-swap model. The server uses the open model, capped at a weak sign. */
export const FACE_MODEL = {
  openSampleFaces: 32,
  openFakesCaught: "all 20",
  openRealFlagged: "8 of 12",
  tunedPublicFaces: 349,
  tunedPublicRight: 90,
  tunedTeamCaught: 13,
} as const;

/** Targets for the final. These are targets, not results. */
export const TARGETS = [
  "95% on original photos",
  "90% on compressed photos",
  "90% on voice notes",
  "90% on live calls",
  "Under 3% of real media called fake",
  "Under 5 seconds per photo",
] as const;
