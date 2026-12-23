// Agent, evidence engine, caller rules and report (Lane A in BUILD.md).
// Runs in the browser. Only remote/client.ts uses the network, and only with consent.
// Pavan's pages call runAgent and checkCaller.

export type * from "@dfd/contract";
export { runAgent, usefulness, type AgentInput, type Runner } from "./agent";
export { decide, type Cause, type Decision, type DecideInput } from "./answer";
export { checkCaller, isBankNumber, normaliseNumber } from "./caller";
export { callerNumberFromLink } from "./caller-link";
export { MEDIAPIPE_FILES, ORT_FILES, engineFiles, type EngineFileBase } from "./assets";
export { PlainError, isPlainError } from "./errors";
export {
  agreeingTests,
  channelLikelihood,
  channelsFor,
  combinedLikelihood,
  contributions,
  logit,
  sigmoid,
  signFor,
  stabilityStatus,
} from "./evidence";
export { ANSWER_LABELS, buildReport, isSample, manipulationOf, sha256Hex } from "./report";
export * as thresholds from "./thresholds";
export type { CheckKind } from "./words";
export { liveWords, originWords } from "./words";
export { PhotoModel, type PhotoModelOptions } from "./photo/model";
export { preparePhoto, type PreparedPhoto } from "./photo/prepare";
export { photoRunners } from "./photo/runners";
export { type Box, type Frame, analyzeHand, analyzeLook, analyzeTurn, glitches } from "./live/analyze";
export { collect, liveRunners, type LiveSession } from "./live/runners";
export { liveVoiceRunner, type LiveVoiceOptions } from "./live/voice";
export { callVoiceRunner, recordSound, type CallVoiceOptions, type SoundRecorderParts } from "./call/voice";
export { LiveTracker, type TrackerOptions } from "./live/tracker";
export { serverHealth, serverRunners, videoRunners, type ServerHealth, type ServerOptions } from "./remote/client";
export { translate, translateCaller, translateReport, type Lang } from "./i18n/translate";
export { fitLiveLimits, type FitOptions, type LabelledSession, type LiveFit, type StepFit } from "./live/fit";
export { ROOM_CODE_PATTERN, callWords, joinCall, makeRoomCode, roomUrl, type Call, type CallMessage, type CallState, type JoinOptions } from "./call/room";
export {
  INSTRUCTIONS,
  onInstruction,
  remoteLiveSession,
  type CheckMessage,
  type FrameSource,
  type RemoteLiveSession,
  type RemoteSessionOptions,
} from "./call/session";
export { FaceFinder, type FaceFinderOptions, type FaceImage, type FaceSearch } from "./face/finder";
export { checkPhoto, type PhotoCheckInput } from "./checks/photo";
export {
  hasC2paStore,
  labelFromStore,
  labelVerified,
  originResult,
  originRunner,
  type LabelReader,
  type OriginLabel,
  type OriginSource,
} from "./checks/origin";
export { c2paLabelReader, c2paSettings, type C2paReaderOptions } from "./checks/c2pa-reader";
