import { WebsiteShell } from "@/components/WebsiteShell";
import Link from "next/link";

const glassCard = {
  borderRadius: "16px",
  background: "rgba(255,255,255,.045)",
  border: "1px solid rgba(255,255,255,.12)",
  backdropFilter: "blur(22px) saturate(140%)",
  WebkitBackdropFilter: "blur(22px) saturate(140%)",
  boxShadow: "inset 0 1px 0 rgba(255,255,255,.1), 0 12px 40px rgba(0,0,0,.35)",
  padding: "18px",
  display: "flex",
  flexDirection: "column" as const,
  gap: "10px",
};

export default function ChecksPage() {
  return (
    <WebsiteShell active="checks" topNotice="Every row on this page is a sample.">
      <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "12px" }}>
          <span
            aria-hidden="true"
            style={{
              width: "12px",
              height: "12px",
              borderRadius: "50%",
              background: "#FFC21A",
              boxShadow: "0 0 16px rgba(255,194,26,.8)",
            }}
          />
          <h1 style={{ margin: 0, fontSize: "22px", fontWeight: 500, letterSpacing: "-0.01em" }}>
            Checks
          </h1>
          <span style={{ color: "#9a9aa3", fontSize: "14px" }}>Past answers on this device</span>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
          <span
            className="chip"
            style={{
              padding: "8px 16px",
              borderRadius: "999px",
              border: "1px solid rgba(255,255,255,.14)",
              background: "rgba(255,255,255,.05)",
              backdropFilter: "blur(14px)",
              WebkitBackdropFilter: "blur(14px)",
              fontSize: "13px",
            }}
          >
            Sample
          </span>
        </div>
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", gap: "14px", alignItems: "stretch" }}>
        <div className="g" style={{ ...glassCard, flex: "1 1 200px" }}>
          <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Checks shown</span>
          <span style={{ fontSize: "26px", fontWeight: 500, color: "#f4f4f5", letterSpacing: "-0.01em" }}>4</span>
          <span style={{ fontSize: "13px", color: "#c9c9cf" }}>All four are samples</span>
        </div>
        <div className="g" style={{ ...glassCard, flex: "1 1 200px" }}>
          <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Files kept</span>
          <span style={{ fontSize: "26px", fontWeight: 500, color: "#f4f4f5", letterSpacing: "-0.01em" }}>0</span>
          <span style={{ fontSize: "13px", color: "#c9c9cf" }}>Only the answer and the fingerprint are saved</span>
        </div>
        <div className="g" style={{ ...glassCard, flex: "1 1 200px" }}>
          <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Phone numbers logged</span>
          <span style={{ fontSize: "26px", fontWeight: 500, color: "#f4f4f5", letterSpacing: "-0.01em" }}>0</span>
          <span style={{ fontSize: "13px", color: "#c9c9cf" }}>Caller checks are never listed here</span>
        </div>
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
        <Link
          className="chip"
          href="#top"
          style={{
            padding: "10px 18px",
            borderRadius: "999px",
            border: "1px solid rgba(255,255,255,.4)",
            background: "rgba(255,255,255,.14)",
            color: "#f4f4f5",
            fontSize: "13px",
          }}
        >
          All
        </Link>
        {["Photo", "Voice", "Video"].map((filter) => (
          <Link
            key={filter}
            className="chip"
            href="#top"
            style={{
              padding: "10px 18px",
              borderRadius: "999px",
              border: "1px solid rgba(255,255,255,.14)",
              background: "rgba(255,255,255,.05)",
              color: "#f4f4f5",
              fontSize: "13px",
            }}
          >
            {filter}
          </Link>
        ))}
      </div>

      <div style={{ overflowX: "auto", borderRadius: "14px", border: "1px solid rgba(255,255,255,.07)", background: "rgba(255,255,255,.03)" }}>
        <table className="t" style={{ minWidth: "980px" }}>
          <thead>
            <tr>
              <th scope="col" style={{ width: "18%" }}>File</th>
              <th scope="col" style={{ width: "12%" }}>When</th>
              <th scope="col" style={{ width: "8%" }}>Type</th>
              <th scope="col" style={{ width: "20%" }}>Answer</th>
              <th scope="col" style={{ width: "10%" }}>Likelihood</th>
              <th scope="col" style={{ width: "20%" }}>Next step</th>
              <th scope="col" style={{ width: "12%" }}>Fingerprint</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">forwarded_photo.jpg</th>
              <td style={{ color: "#c9c9cf", fontVariantNumeric: "tabular-nums" }}>Today, 18:42</td>
              <td style={{ color: "#c9c9cf", fontVariantNumeric: "tabular-nums" }}>Photo</td>
              <td style={{ color: "#FFCB3D", fontVariantNumeric: "tabular-nums" }}>Likely manipulated</td>
              <td style={{ color: "#c9c9cf", fontVariantNumeric: "tabular-nums" }}>0.94</td>
              <td style={{ color: "#c9c9cf", fontVariantNumeric: "tabular-nums" }}>Ask the sender for the original file</td>
              <td style={{ color: "#c9c9cf", fontVariantNumeric: "tabular-nums" }}>9f2c41d8…b07e3a15</td>
            </tr>
            <tr>
              <th scope="row">family_group.jpg</th>
              <td style={{ color: "#c9c9cf", fontVariantNumeric: "tabular-nums" }}>Today, 17:05</td>
              <td style={{ color: "#c9c9cf", fontVariantNumeric: "tabular-nums" }}>Photo</td>
              <td style={{ color: "#0BEBE9", fontVariantNumeric: "tabular-nums" }}>No sign of manipulation found</td>
              <td style={{ color: "#c9c9cf", fontVariantNumeric: "tabular-nums" }}>0.06</td>
              <td style={{ color: "#c9c9cf", fontVariantNumeric: "tabular-nums" }}><br /></td>
              <td style={{ color: "#c9c9cf", fontVariantNumeric: "tabular-nums" }}>41ab07c2…e19d55f0</td>
            </tr>
            <tr>
              <th scope="row">profile_pic.png</th>
              <td style={{ color: "#c9c9cf", fontVariantNumeric: "tabular-nums" }}>Today, 15:31</td>
              <td style={{ color: "#c9c9cf", fontVariantNumeric: "tabular-nums" }}>Photo</td>
              <td style={{ color: "#f4f4f5", fontVariantNumeric: "tabular-nums" }}>Inconclusive</td>
              <td style={{ color: "#c9c9cf", fontVariantNumeric: "tabular-nums" }}>0.62</td>
              <td style={{ color: "#c9c9cf", fontVariantNumeric: "tabular-nums" }}>A face is present. Allow the server test</td>
              <td style={{ color: "#c9c9cf", fontVariantNumeric: "tabular-nums" }}>c7730e9a…08b2d4c1</td>
            </tr>
            <tr>
              <th scope="row">voice_note.ogg</th>
              <td style={{ color: "#c9c9cf", fontVariantNumeric: "tabular-nums" }}>Today, 12:18</td>
              <td style={{ color: "#c9c9cf", fontVariantNumeric: "tabular-nums" }}>Voice</td>
              <td style={{ color: "#f4f4f5", fontVariantNumeric: "tabular-nums" }}>Inconclusive</td>
              <td style={{ color: "#c9c9cf", fontVariantNumeric: "tabular-nums" }}>0.50</td>
              <td style={{ color: "#c9c9cf", fontVariantNumeric: "tabular-nums" }}>Voice model is not connected yet</td>
              <td style={{ color: "#c9c9cf", fontVariantNumeric: "tabular-nums" }}>5d02b6f1…a93c7e24</td>
            </tr>
          </tbody>
        </table>
      </div>
    </WebsiteShell>
  );
}
