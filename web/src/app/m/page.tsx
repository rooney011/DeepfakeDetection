import { MobileShell } from "@/components/MobileShell";
import Link from "next/link";

const mobileGlass = {
  borderRadius: "18px",
  background: "rgba(255,255,255,.055)",
  border: "1px solid rgba(255,255,255,.13)",
  backdropFilter: "blur(22px) saturate(140%)",
  WebkitBackdropFilter: "blur(22px) saturate(140%)",
  boxShadow: "inset 0 1px 0 rgba(255,255,255,.1), 0 12px 40px rgba(0,0,0,.35)",
  padding: "16px",
  display: "flex",
  alignItems: "center" as const,
  gap: "14px",
  color: "#f4f4f5",
};

const iconBox = {
  width: "44px",
  height: "44px",
  borderRadius: "14px",
  background: "rgba(255,255,255,.08)",
  border: "1px solid rgba(255,255,255,.14)",
  display: "flex",
  alignItems: "center" as const,
  justifyContent: "center" as const,
  flex: "none" as const,
};

export default function MobileHomePage() {
  return (
    <MobileShell active="home">
      <main id="top" style={{ flex: 1, minHeight: 0, padding: "20px 20px 16px", display: "flex", flexDirection: "column", gap: "14px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "12px", minHeight: "44px" }}>
          <svg viewBox="0 0 120 120" aria-hidden="true" style={{ width: "30px", height: "30px", flex: "none" }}>
            <circle cx="60" cy="60" r="40" fill="none" stroke="#ffffff" strokeWidth="8" />
            <rect x="2" y="49" width="116" height="22" rx="11" fill="#FFC21A" stroke="#000000" strokeWidth="6" transform="rotate(-28 60 60)" />
          </svg>
          <h1 style={{ margin: 0, fontSize: "22px", fontWeight: 500, letterSpacing: "-0.01em", flex: 1 }}>
            What do you want to check?
          </h1>
        </div>

        <Link className="g" href="/m/file" style={mobileGlass}>
          <span aria-hidden="true" style={iconBox}>
            <svg className="ico" viewBox="0 0 24 24" aria-hidden="true" style={{ width: "22px", height: "22px" }}>
              <path d="M14 3H7a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1V7zM14 3v4h4" />
            </svg>
          </span>
          <span style={{ flex: 1, display: "flex", flexDirection: "column", gap: "2px" }}>
            <span style={{ fontSize: "16px", fontWeight: 500 }}>A file</span>
            <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Photo, voice note or short video</span>
          </span>
          <svg className="ico" viewBox="0 0 24 24" aria-hidden="true" style={{ width: "20px", height: "20px", flex: "none" }}>
            <path d="M9 5l7 7-7 7" />
          </svg>
        </Link>

        <Link className="g" href="/m/person" style={mobileGlass}>
          <span aria-hidden="true" style={iconBox}>
            <svg className="ico" viewBox="0 0 24 24" aria-hidden="true" style={{ width: "22px", height: "22px" }}>
              <circle cx="12" cy="8" r="4" />
              <path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" />
            </svg>
          </span>
          <span style={{ flex: 1, display: "flex", flexDirection: "column", gap: "2px" }}>
            <span style={{ fontSize: "16px", fontWeight: 500 }}>A person</span>
            <span style={{ fontSize: "12px", color: "#9a9aa3" }}>On a live call, through our link</span>
          </span>
          <svg className="ico" viewBox="0 0 24 24" aria-hidden="true" style={{ width: "20px", height: "20px", flex: "none" }}>
            <path d="M9 5l7 7-7 7" />
          </svg>
        </Link>

        <Link className="g" href="/m/caller" style={mobileGlass}>
          <span aria-hidden="true" style={iconBox}>
            <svg className="ico" viewBox="0 0 24 24" aria-hidden="true" style={{ width: "22px", height: "22px" }}>
              <path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a1 1 0 0 1-1 1A15 15 0 0 1 4 5a1 1 0 0 1 1-1z" />
            </svg>
          </span>
          <span style={{ flex: 1, display: "flex", flexDirection: "column", gap: "2px" }}>
            <span style={{ fontSize: "16px", fontWeight: 500 }}>A caller</span>
            <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Three questions during the call</span>
          </span>
          <svg className="ico" viewBox="0 0 24 24" aria-hidden="true" style={{ width: "20px", height: "20px", flex: "none" }}>
            <path d="M9 5l7 7-7 7" />
          </svg>
        </Link>

        <Link className="g" href="/m/said" style={mobileGlass}>
          <span aria-hidden="true" style={iconBox}>
            <svg className="ico" viewBox="0 0 24 24" aria-hidden="true" style={{ width: "22px", height: "22px" }}>
              <path d="M4 5h16v11H10l-5 4v-4H4zM8 9h8M8 12h5" />
            </svg>
          </span>
          <span style={{ flex: 1, display: "flex", flexDirection: "column", gap: "2px" }}>
            <span style={{ fontSize: "16px", fontWeight: 500 }}>What was said</span>
            <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Words in a video or voice note, checked on the web</span>
          </span>
          <svg className="ico" viewBox="0 0 24 24" aria-hidden="true" style={{ width: "20px", height: "20px", flex: "none" }}>
            <path d="M9 5l7 7-7 7" />
          </svg>
        </Link>

        <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginTop: "6px" }}>
          <h2 style={{ margin: 0, fontSize: "16px", fontWeight: 500 }}>Latest check</h2>
          <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Sample</span>
        </div>

        <Link className="g" href="/m/result" style={{ ...mobileGlass, gap: "12px" }}>
          <span style={{ flex: 1, display: "flex", flexDirection: "column", gap: "4px" }}>
            <span style={{ fontSize: "12px", color: "#9a9aa3" }}>forwarded_photo.jpg</span>
            <span style={{ fontSize: "20px", fontWeight: 500, color: "#FFCB3D", letterSpacing: "-0.01em" }}>
              Likely manipulated
            </span>
            <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Likelihood 0.94, 3 tests in 2.1 s</span>
          </span>
          <svg className="ico" viewBox="0 0 24 24" aria-hidden="true" style={{ width: "20px", height: "20px" }}>
            <path d="M9 5l7 7-7 7" />
          </svg>
        </Link>
      </main>
    </MobileShell>
  );
}
