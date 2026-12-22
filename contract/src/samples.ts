// Sample results, for building screens and tests before the real tests are connected.
// Every test result here has source "sample". Never show one without the word "Sample".
// After editing this file, run `npm run samples -w @dfd/contract` to rewrite samples/*.json.

import type { Answer, CallerResult, Report, TestResult } from "./index";

const CREATED_AT = "2026-12-22T12:00:00.000Z";
const SAMPLE_HASH = "af2bdbe1aa9b6ec1e2ade1d694f41fc71a831d0268e9891562113d8a62add1bf"; // SHA-256 of the word "sample"
const CALL_THE_CARD = "Hang up and call the number printed on your card.";

const qualityPassed: TestResult = {
  id: "quality",
  source: "sample",
  status: "done",
  probability: null,
  sign: "none",
  finding: "The photo is sharp and large enough to check.",
  ms: 40,
};

const noOriginLabel: TestResult = {
  id: "origin",
  source: "sample",
  status: "done",
  probability: null,
  sign: "none",
  finding: "This photo has no label saying where it came from. That is common and means nothing on its own.",
  ms: 15,
};

export const sampleReports: Record<Answer, Report> = {
  likely_manipulated: {
    id: "sample-likely-manipulated",
    kind: "photo",
    createdAt: CREATED_AT,
    answer: "likely_manipulated",
    likelihood: 0.96,
    manipulation: "ai_made_image",
    steps: [
      {
        test: "quality",
        why: "First check that the photo is clear enough to test.",
        result: qualityPassed,
        likelihoodAfter: 0.5,
      },
      {
        test: "photo",
        why: "The photo test is the most useful test for a photo, and it runs on this phone.",
        result: {
          id: "photo",
          source: "sample",
          status: "done",
          probability: 0.96,
          sign: "strong_fake",
          finding: "The photo test found strong signs that this image was made by AI.",
          ms: 1800,
        },
        likelihoodAfter: 0.96,
      },
      {
        test: "stability",
        why: "Check that a small change to the photo does not flip the answer.",
        result: {
          id: "stability",
          source: "sample",
          status: "done",
          probability: 0.93,
          sign: "strong_fake",
          finding: "The sign held after a small change to the photo.",
          ms: 1700,
        },
        likelihoodAfter: 0.96,
      },
    ],
    reason: "The photo test found strong signs of an AI-made image, and the sign held after a small change.",
    nextStep: "Do not forward this photo or act on it. Ask the sender where it came from.",
    sha256: SAMPLE_HASH,
  },

  no_sign_found: {
    id: "sample-no-sign-found",
    kind: "photo",
    createdAt: CREATED_AT,
    answer: "no_sign_found",
    likelihood: 0.06,
    manipulation: null,
    steps: [
      {
        test: "quality",
        why: "First check that the photo is clear enough to test.",
        result: qualityPassed,
        likelihoodAfter: 0.5,
      },
      {
        test: "photo",
        why: "The photo test is the most useful test for a photo, and it runs on this phone.",
        result: {
          id: "photo",
          source: "sample",
          status: "done",
          probability: 0.06,
          sign: "none",
          finding: "The photo test found no sign that this image was made by AI.",
          ms: 1800,
        },
        likelihoodAfter: 0.06,
      },
      {
        test: "origin",
        why: "Look for a label that says where the photo came from.",
        result: noOriginLabel,
        likelihoodAfter: 0.06,
      },
    ],
    reason: "Every test that applies to this photo found no sign of manipulation. No test can prove a photo is untouched.",
    nextStep: "If this photo asks you to send money or act fast, check with the person another way first.",
    sha256: SAMPLE_HASH,
  },

  inconclusive: {
    id: "sample-inconclusive",
    kind: "photo",
    createdAt: CREATED_AT,
    answer: "inconclusive",
    likelihood: 0.32,
    manipulation: null,
    steps: [
      {
        test: "quality",
        why: "First check that the photo is clear enough to test.",
        result: qualityPassed,
        likelihoodAfter: 0.5,
      },
      {
        test: "photo",
        why: "The photo test is the most useful test for a photo, and it runs on this phone.",
        result: {
          id: "photo",
          source: "sample",
          status: "done",
          probability: 0.32,
          sign: "none",
          finding: "The photo test found no clear sign either way.",
          ms: 1800,
        },
        likelihoodAfter: 0.32,
      },
      {
        test: "origin",
        why: "Look for a label that says where the photo came from.",
        result: noOriginLabel,
        likelihoodAfter: 0.32,
      },
      {
        test: "face_swap",
        why: "The photo has a face, so a face-swap test would help.",
        result: {
          id: "face_swap",
          source: "sample",
          status: "skipped",
          probability: null,
          sign: "not_useful",
          finding: "Skipped. This test sends the photo to our server, and you did not allow that.",
          ms: 0,
        },
        likelihoodAfter: 0.32,
      },
    ],
    reason: "This photo has a face, and the face-swap test did not run because it needs your permission to send the photo to our server.",
    nextStep: "Allow the face-swap test, or ask the person to join a live check.",
    sha256: SAMPLE_HASH,
  },
};

export const sampleCallerResults: Record<CallerResult["answer"], CallerResult> = {
  likely_scam: {
    answer: "likely_scam",
    reasons: [
      "They asked for an OTP. Your bank will never ask for one on a call.",
      "They say they are your bank, but the number does not start with 1600.",
    ],
    nextStep: CALL_THE_CARD,
  },
  cannot_confirm: {
    answer: "cannot_confirm",
    reasons: [
      "They did not ask for an OTP, PIN or card number.",
      "Their details match your bank app, but some scammers know these details too, so this proves nothing.",
    ],
    nextStep: CALL_THE_CARD,
  },
};
