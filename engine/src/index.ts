export type {
  Answer,
  CallerInput,
  CallerResult,
  Kind,
  Report,
  Step,
  TestId,
  TestResult,
} from "@deepfake/contract";

export {
  ANSWER_THRESHOLDS,
  LIVE_THRESHOLDS,
  MAX_AGENT_SECONDS,
  ORIGIN_THRESHOLDS,
  PHOTO_PREPROCESS,
  PRIOR_LIKELIHOOD,
  QUALITY_THRESHOLDS,
  STABILITY_THRESHOLDS,
  TEST_POLICIES,
  type Language,
} from "./thresholds";

export {
  combineLikelihood,
  countAgreeingFakeTests,
  decideAnswer,
  isPhotoCancelledByStability,
  logit,
  sigmoid,
  type AnswerDecision,
  type DecisionContext,
} from "./evidence";

export {
  evaluateCaller,
  isBank1600Number,
  normalizeDigits,
} from "./caller";

export {
  getApplicableTests,
  runAgent,
  scoreTestUsefulness,
  type AgentInput,
  type TestRunner,
} from "./agent";

export {
  getCallerText,
  getReportText,
  type CallerCopy,
  type ReportCopy,
} from "./templates";
