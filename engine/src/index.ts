// Agent, evidence engine, caller rules and report (Lane A in BUILD.md).
// Runs in the browser with no network. Pavan's pages call runAgent and checkCaller.

export type * from "@dfd/contract";
export { runAgent, usefulness, type AgentInput, type Runner } from "./agent";
export { decide, type Cause, type Decision, type DecideInput } from "./answer";
export { checkCaller, normaliseNumber } from "./caller";
export {
  agreeingTests,
  channelLikelihood,
  combinedLikelihood,
  contributions,
  logit,
  sigmoid,
  signFor,
  stabilityStatus,
} from "./evidence";
export { buildReport, manipulationOf, sha256Hex } from "./report";
export * as thresholds from "./thresholds";
export type { CheckKind } from "./words";
export { PhotoModel, type PhotoModelOptions } from "./photo/model";
export { preparePhoto, type PreparedPhoto } from "./photo/prepare";
export { photoRunners } from "./photo/runners";
export { type Box, type Frame, analyzeHand, analyzeLook, analyzeTurn, glitches } from "./live/analyze";
export { collect, liveRunners, type LiveSession } from "./live/runners";
export { LiveTracker, type TrackerOptions } from "./live/tracker";
