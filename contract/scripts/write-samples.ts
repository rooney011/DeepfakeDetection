// Writes samples/*.json from src/samples.ts, for the server and anyone not using TypeScript.

import { mkdirSync, writeFileSync } from "node:fs";
import { sampleCallerResults, sampleReports } from "../src/samples";

const dir = new URL("../samples/", import.meta.url);
mkdirSync(dir, { recursive: true });

const write = (name: string, value: unknown) =>
  writeFileSync(new URL(name, dir), JSON.stringify(value, null, 2) + "\n");

for (const [answer, report] of Object.entries(sampleReports)) write(`report.${answer}.json`, report);
for (const [answer, result] of Object.entries(sampleCallerResults)) write(`caller.${answer}.json`, result);
