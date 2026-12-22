import type { Report } from "@deepfake/contract";
import likelyManipulated from "@deepfake/contract/samples/likely_manipulated";
import noSignFound from "@deepfake/contract/samples/no_sign_found";
import inconclusive from "@deepfake/contract/samples/inconclusive";

const samples: Report[] = [
  likelyManipulated as Report,
  noSignFound as Report,
  inconclusive as Report,
];

export default function DevPage() {
  return (
    <main>
      <h1>Dev Harness (Unstyled)</h1>
      <p>Sample contract reports (Step 0 foundation):</p>
      {samples.map((report) => (
        <section key={report.id}>
          <h2>
            {report.answer} ({Math.round(report.likelihood * 100)}%)
          </h2>
          <p>{report.reason}</p>
          <p>Next step: {report.nextStep}</p>
        </section>
      ))}
    </main>
  );
}
