"use client";

import { MobileShell } from "@/components/MobileShell";
import { clearReports, listReports } from "@/lib/reports";
import {
  consentDefault,
  defaultServerUrl,
  language,
  savedServerUrl,
  serverHealthLine,
  serverUrl,
  serverUrlProblem,
  setConsentDefault,
  setLanguage,
  setServerUrl,
} from "@/lib/settings";
import { serverHealth, type Lang } from "@dfd/engine";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

const mobileCard = {
  borderRadius: "18px",
  background: "rgba(255,255,255,.055)",
  border: "1px solid rgba(255,255,255,.13)",
  backdropFilter: "blur(22px) saturate(140%)",
  WebkitBackdropFilter: "blur(22px) saturate(140%)",
  boxShadow: "inset 0 1px 0 rgba(255,255,255,.1), 0 12px 40px rgba(0,0,0,.35)",
  padding: "16px",
  display: "flex",
  flexDirection: "column" as const,
  gap: "8px",
};

const checkboxStyle = {
  width: "22px",
  height: "22px",
  margin: 0,
  accentColor: "#FFC21A",
  flex: "none" as const,
};

// The small pill buttons Pavan uses for filters on the checks page.
const pillButton = {
  padding: "10px 18px",
  borderRadius: "999px",
  border: "1px solid rgba(255,255,255,.14)",
  background: "rgba(255,255,255,.05)",
  color: "#f4f4f5",
  fontSize: "13px",
  flex: "none" as const,
};

// The search box in WebsiteShell's top bar.
const addressInput = {
  flex: "1 1 160px",
  minWidth: 0,
  height: "44px",
  boxSizing: "border-box" as const,
  padding: "0 14px",
  borderRadius: "12px",
  background: "rgba(255,255,255,.05)",
  border: "1px solid rgba(255,255,255,.12)",
  color: "#f4f4f5",
  font: "inherit",
};

const LANGUAGES: { lang: Lang; id: string; name: string; status: string }[] = [
  { lang: "en", id: "m-en", name: "English", status: "Ready" },
  { lang: "te", id: "m-te", name: "Telugu", status: "Draft, report text only" },
  { lang: "hi", id: "m-hi", name: "Hindi", status: "Draft, report text only" },
];

export default function MobileMorePage() {
  // Read after the first render: the server render has no localStorage, and both must match.
  const [lang, setLang] = useState<Lang>("en");
  const [address, setAddress] = useState("");
  const [placeholder, setPlaceholder] = useState("");
  const [addressNote, setAddressNote] = useState<string | null>(null);
  const [health, setHealth] = useState("Checking the model server…");
  const [kept, setKept] = useState<number | null>(null);
  const [sendDefault, setSendDefault] = useState(false);
  const [sendNote, setSendNote] = useState<string | null>(null);

  // Only the latest health check may write its line, and none after the page is left.
  const latestCheck = useRef(0);
  const checkServer = useCallback(() => {
    const ticket = ++latestCheck.current;
    setHealth("Checking the model server…");
    void serverHealth(serverUrl()).then((result) => {
      if (ticket === latestCheck.current) setHealth(serverHealthLine(result));
    });
  }, []);

  useEffect(() => {
    setLang(language());
    setSendDefault(consentDefault());
    setAddress(savedServerUrl());
    setPlaceholder(defaultServerUrl());
    setKept(listReports().length);
    checkServer();
    return () => {
      latestCheck.current++;
    };
  }, [checkServer]);

  // Shows what was really saved: if this browser blocks storage, the box goes back to off and says why.
  const chooseSend = (on: boolean) => {
    setConsentDefault(on);
    const saved = consentDefault();
    setSendDefault(saved);
    setSendNote(saved === on ? null : "This browser blocks saving settings, so it stays off.");
  };

  const chooseLanguage = (next: Lang) => {
    setLanguage(next);
    setLang(next);
  };

  const saveAddress = () => {
    const problem = serverUrlProblem(address);
    if (problem) {
      setAddressNote(problem);
      return;
    }
    setServerUrl(address);
    setAddress(savedServerUrl());
    setAddressNote(address.trim() ? "Saved" : "Saved. Using this site's own server");
    checkServer();
  };

  const clearPast = () => {
    clearReports();
    setKept(listReports().length);
  };

  return (
    <MobileShell active="more">
      <main id="top" style={{ flex: 1, minHeight: 0, padding: "20px 20px 16px", display: "flex", flexDirection: "column", gap: "14px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "12px", minHeight: "44px" }}>
          <span aria-hidden="true" style={{ width: "12px", height: "12px", borderRadius: "50%", background: "#FFC21A", boxShadow: "0 0 16px rgba(255,194,26,.8)", flex: "none" }} />
          <h1 style={{ margin: 0, fontSize: "22px", fontWeight: 500, letterSpacing: "-0.01em", flex: 1 }}>
            More
          </h1>
        </div>

        <div style={{ ...mobileCard, gap: "2px", padding: "8px 16px" }}>
          <Link
            href="/checks"
            style={{
              display: "flex",
              alignItems: "center",
              gap: "12px",
              minHeight: "48px",
              padding: "4px 0",
              color: "#f4f4f5",
              borderBottom: "1px solid rgba(255,255,255,.08)",
            }}
          >
            <span style={{ flex: 1, display: "flex", flexDirection: "column" }}>
              <span style={{ fontWeight: 500 }}>Past checks</span>
              <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Answers and fingerprints only</span>
            </span>
            <svg className="ico" viewBox="0 0 24 24" aria-hidden="true" style={{ width: "18px", height: "18px" }}>
              <path d="M9 5l7 7-7 7" />
            </svg>
          </Link>
          <Link
            href="/models"
            style={{
              display: "flex",
              alignItems: "center",
              gap: "12px",
              minHeight: "48px",
              padding: "4px 0",
              color: "#f4f4f5",
              borderBottom: "1px solid rgba(255,255,255,.08)",
            }}
          >
            <span style={{ flex: 1, display: "flex", flexDirection: "column" }}>
              <span style={{ fontWeight: 500 }}>Models</span>
              <span style={{ fontSize: "12px", color: "#9a9aa3" }}>What each one can and cannot do</span>
            </span>
            <svg className="ico" viewBox="0 0 24 24" aria-hidden="true" style={{ width: "18px", height: "18px" }}>
              <path d="M9 5l7 7-7 7" />
            </svg>
          </Link>
          <Link
            href="/help"
            style={{
              display: "flex",
              alignItems: "center",
              gap: "12px",
              minHeight: "48px",
              padding: "4px 0",
              color: "#f4f4f5",
            }}
          >
            <span style={{ flex: 1, display: "flex", flexDirection: "column" }}>
              <span style={{ fontWeight: 500 }}>Help</span>
              <span style={{ fontSize: "12px", color: "#9a9aa3" }}>How to read an answer</span>
            </span>
            <svg className="ico" viewBox="0 0 24 24" aria-hidden="true" style={{ width: "18px", height: "18px" }}>
              <path d="M9 5l7 7-7 7" />
            </svg>
          </Link>
        </div>

        <div style={{ ...mobileCard, gap: "2px" }}>
          <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Privacy</span>
          <div style={{ display: "flex", gap: "12px", alignItems: "flex-start", padding: "12px 0", borderBottom: "1px solid rgba(255,255,255,.08)" }}>
            {/* Off unless the user turns it on here: that is their agreement (CLAUDE.md rule 7). It only sets how the
                consent box on Check a file starts; the box still shows for each file. */}
            <input
              id="m-server"
              type="checkbox"
              checked={sendDefault}
              onChange={(event) => chooseSend(event.target.checked)}
              style={checkboxStyle}
            />
            <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
              <label htmlFor="m-server" style={{ fontWeight: 500 }}>Send media to our server</label>
              <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Off until you turn it on. When on, the box on Check a file starts ticked. You can untick it for any file</span>
                {sendNote ? <span style={{ fontSize: "12px", color: "#9a9aa3" }}>{sendNote}</span> : null}
            </div>
          </div>
          <div style={{ display: "flex", gap: "12px", alignItems: "flex-start", padding: "12px 0", borderBottom: "1px solid rgba(255,255,255,.08)" }}>
            <input id="m-keep" type="checkbox" defaultChecked disabled style={checkboxStyle} />
            <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
              <label htmlFor="m-keep" style={{ fontWeight: 500 }}>Never keep uploaded media</label>
              <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Always on</span>
            </div>
          </div>
          <div style={{ display: "flex", gap: "12px", alignItems: "flex-start", padding: "12px 0", borderBottom: "1px solid rgba(255,255,255,.08)" }}>
            <input id="m-popup" type="checkbox" disabled style={checkboxStyle} />
            <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
              <label htmlFor="m-popup" style={{ fontWeight: 500 }}>Pop-up on unknown calls</label>
              <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Android 10 or newer. Turn it on in our Android app</span>
            </div>
          </div>
          <div style={{ display: "flex", gap: "12px", alignItems: "center", padding: "12px 0" }}>
            <div style={{ display: "flex", flexDirection: "column", gap: "2px", flex: 1, minWidth: 0 }}>
              <span style={{ fontWeight: 500 }}>Past checks on this phone</span>
              <span style={{ fontSize: "12px", color: "#9a9aa3" }}>
                {kept === null ? "Answers and fingerprints only" : `${kept} kept. Answers and fingerprints only`}
              </span>
            </div>
            <button type="button" className="chip" onClick={clearPast} disabled={!kept} style={pillButton}>
              Clear
            </button>
          </div>
        </div>

        <div style={{ ...mobileCard, gap: "2px" }}>
          <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Report</span>
          <div style={{ display: "flex", gap: "12px", alignItems: "flex-start", padding: "12px 0" }}>
            <input id="m-ai" type="checkbox" disabled style={checkboxStyle} />
            <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
              <label htmlFor="m-ai" style={{ fontWeight: 500 }}>Let AI reword the report</label>
              <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Not built yet. It never decides the answer</span>
            </div>
          </div>
        </div>

        <div style={mobileCard}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "10px" }}>
            <span style={{ fontWeight: 500 }}>Language</span>
            <span style={{ fontSize: "13px", color: "#c9c9cf" }}>Telugu and Hindi are drafts</span>
          </div>
          {LANGUAGES.map((option, index) => (
            <div
              key={option.lang}
              style={{
                display: "flex",
                gap: "12px",
                alignItems: "flex-start",
                padding: "12px 0",
                borderBottom: index < LANGUAGES.length - 1 ? "1px solid rgba(255,255,255,.08)" : undefined,
              }}
            >
              <input
                id={option.id}
                name="m-lang"
                type="radio"
                checked={lang === option.lang}
                onChange={() => chooseLanguage(option.lang)}
                style={checkboxStyle}
              />
              <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                <label htmlFor={option.id} style={{ fontWeight: 500 }}>{option.name}</label>
                <span style={{ fontSize: "12px", color: "#9a9aa3" }}>{option.status}</span>
              </div>
            </div>
          ))}
        </div>

        <div style={{ ...mobileCard, gap: "2px" }}>
          <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Model server</span>
          <div style={{ display: "flex", flexDirection: "column", gap: "8px", padding: "12px 0" }}>
            <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
              <label htmlFor="m-address" style={{ fontWeight: 500 }}>Server address</label>
              <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Leave it empty to use this site&apos;s own server</span>
            </div>
            <form
              noValidate
              onSubmit={(event) => {
                event.preventDefault();
                saveAddress();
              }}
              style={{ display: "flex", gap: "10px", alignItems: "center" }}
            >
              <input
                id="m-address"
                type="url"
                inputMode="url"
                autoComplete="off"
                spellCheck={false}
                placeholder={placeholder}
                value={address}
                onChange={(event) => {
                  setAddress(event.target.value);
                  setAddressNote(null);
                }}
                style={addressInput}
              />
              <button type="submit" className="chip" style={pillButton}>
                Save
              </button>
            </form>
            {addressNote ? <span style={{ fontSize: "12px", color: "#9a9aa3" }}>{addressNote}</span> : null}
            <span role="status" style={{ fontSize: "12px", color: "#9a9aa3" }}>
              {health}
            </span>
          </div>
        </div>
      </main>
    </MobileShell>
  );
}
