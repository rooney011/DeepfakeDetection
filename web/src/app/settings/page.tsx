"use client";

import { WebsiteShell } from "@/components/WebsiteShell";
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
import { useCallback, useEffect, useRef, useState } from "react";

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

const checkboxStyle = {
  width: "20px",
  height: "20px",
  margin: "2px 0 0",
  accentColor: "#FFC21A",
  flex: "none" as const,
};

const radioStyle = { width: "20px", height: "20px", margin: "1px 0 0", accentColor: "#FFC21A", flex: "none" as const };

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
  flex: "1 1 220px",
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
  { lang: "en", id: "s-en", name: "English", status: "Ready" },
  { lang: "te", id: "s-te", name: "Telugu", status: "Draft. Report text only" },
  { lang: "hi", id: "s-hi", name: "Hindi", status: "Draft. Report text only" },
];

export default function SettingsPage() {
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
    setAddressNote(address.trim() ? "Saved." : "Saved. Using this site's own server.");
    checkServer();
  };

  const clearPast = () => {
    clearReports();
    setKept(listReports().length);
  };

  return (
    <WebsiteShell active="settings">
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
            Settings
          </h1>
          <span style={{ color: "#9a9aa3", fontSize: "14px" }}>
            What leaves this phone, and what never does
          </span>
        </div>
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", gap: "20px", alignItems: "stretch" }}>
        <div style={{ flex: "1 1 380px", minWidth: 0, display: "flex", flexDirection: "column", gap: "14px" }}>
          <div style={{ ...glassCard, gap: 0 }}>
            <span style={{ fontSize: "16px", fontWeight: 500, color: "#f4f4f5", letterSpacing: "-0.01em" }}>
              Privacy
            </span>
            {/* Off unless the user turns it on here: that is their agreement (CLAUDE.md rule 7). It only sets how the
                consent box on Check a file starts; the box still shows for each file. */}
            <div style={{ display: "flex", gap: "14px", alignItems: "flex-start", padding: "14px 0", borderBottom: "1px solid rgba(255,255,255,.07)" }}>
              <input
                id="s-server"
                type="checkbox"
                checked={sendDefault}
                onChange={(event) => chooseSend(event.target.checked)}
                style={checkboxStyle}
              />
              <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                <label htmlFor="s-server" style={{ fontWeight: 500 }}>
                  Send media to our server for face and voice tests
                </label>
                <span style={{ fontSize: "13px", color: "#c9c9cf" }}>
                  Off until you turn it on. When on, the box on Check a file starts ticked, and you can untick it for any file.
                </span>
                {sendNote ? <span style={{ fontSize: "13px", color: "#c9c9cf" }}>{sendNote}</span> : null}
              </div>
            </div>
            <div style={{ display: "flex", gap: "14px", alignItems: "flex-start", padding: "14px 0", borderBottom: "1px solid rgba(255,255,255,.07)" }}>
              <input id="s-keep" type="checkbox" defaultChecked disabled style={checkboxStyle} />
              <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                <label htmlFor="s-keep" style={{ fontWeight: 500 }}>Never keep uploaded media</label>
                <span style={{ fontSize: "13px", color: "#c9c9cf" }}>
                  Always on. Files are processed, then deleted.
                </span>
              </div>
            </div>
            <div style={{ display: "flex", gap: "14px", alignItems: "flex-start", padding: "14px 0", borderBottom: "1px solid rgba(255,255,255,.07)" }}>
              <input id="s-phone" type="checkbox" defaultChecked disabled style={checkboxStyle} />
              <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                <label htmlFor="s-phone" style={{ fontWeight: 500 }}>Never log phone numbers</label>
                <span style={{ fontSize: "13px", color: "#c9c9cf" }}>Always on.</span>
              </div>
            </div>
            <div style={{ display: "flex", gap: "14px", alignItems: "center", padding: "14px 0" }}>
              <div style={{ display: "flex", flexDirection: "column", gap: "4px", flex: 1, minWidth: 0 }}>
                <span style={{ fontWeight: 500 }}>Past checks on this device</span>
                <span style={{ fontSize: "13px", color: "#c9c9cf" }}>
                  {kept === null ? "Answers and fingerprints only, never the files." : `${kept} kept. Answers and fingerprints only, never the files.`}
                </span>
              </div>
              <button type="button" className="chip" onClick={clearPast} disabled={!kept} style={pillButton}>
                Clear past checks
              </button>
            </div>
          </div>

          <div style={{ ...glassCard, gap: 0 }}>
            <span style={{ fontSize: "16px", fontWeight: 500, color: "#f4f4f5", letterSpacing: "-0.01em" }}>
              Caller check
            </span>
            <div style={{ display: "flex", gap: "14px", alignItems: "flex-start", padding: "14px 0", borderBottom: "1px solid rgba(255,255,255,.07)" }}>
              <input id="s-popup" type="checkbox" disabled style={checkboxStyle} />
              <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                <label htmlFor="s-popup" style={{ fontWeight: 500 }}>
                  Show a pop-up when an unknown number calls
                </label>
                <span style={{ fontSize: "13px", color: "#c9c9cf" }}>Android 10 or newer. Turn it on in our Android app.</span>
              </div>
            </div>
            <div style={{ display: "flex", gap: "14px", alignItems: "flex-start", padding: "14px 0", borderBottom: "1px solid rgba(255,255,255,.07)" }}>
              <input id="s-word" type="checkbox" defaultChecked disabled style={checkboxStyle} />
              <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                <label htmlFor="s-word" style={{ fontWeight: 500 }}>
                  Never show the word &quot;Spam&quot; on a call
                </label>
                <span style={{ fontSize: "13px", color: "#c9c9cf" }}>
                  Always on. We cannot know that while it rings.
                </span>
              </div>
            </div>
          </div>
        </div>

        <div style={{ flex: "1 1 380px", minWidth: 0, display: "flex", flexDirection: "column", gap: "14px" }}>
          <div style={{ ...glassCard, gap: 0 }}>
            <span style={{ fontSize: "16px", fontWeight: 500, color: "#f4f4f5", letterSpacing: "-0.01em" }}>
              Report
            </span>
            <div style={{ display: "flex", gap: "14px", alignItems: "flex-start", padding: "14px 0", borderBottom: "1px solid rgba(255,255,255,.07)" }}>
              <input id="s-ai" type="checkbox" disabled style={checkboxStyle} />
              <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                <label htmlFor="s-ai" style={{ fontWeight: 500 }}>Let AI reword the report</label>
                <span style={{ fontSize: "13px", color: "#c9c9cf" }}>
                  Optional. It only rewords finished facts. Not built yet: a fixed template writes every report.
                </span>
              </div>
            </div>
            <div style={{ display: "flex", gap: "14px", alignItems: "flex-start", padding: "14px 0", borderBottom: "1px solid rgba(255,255,255,.07)" }}>
              <input id="s-hash" type="checkbox" defaultChecked disabled style={checkboxStyle} />
              <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                <label htmlFor="s-hash" style={{ fontWeight: 500 }}>Add the file fingerprint (SHA-256)</label>
                <span style={{ fontSize: "13px", color: "#c9c9cf" }}>
                  Always on. Shows whether the file changed after the check.
                </span>
              </div>
            </div>
          </div>

          <div className="g" style={glassCard}>
            <span style={{ fontSize: "16px", fontWeight: 500, color: "#f4f4f5", letterSpacing: "-0.01em" }}>
              Language
            </span>
            {LANGUAGES.map((option) => (
              <div key={option.lang} style={{ display: "flex", gap: "12px", alignItems: "flex-start" }}>
                <input
                  id={option.id}
                  name="lang"
                  type="radio"
                  checked={lang === option.lang}
                  onChange={() => chooseLanguage(option.lang)}
                  style={radioStyle}
                />
                <div style={{ display: "flex", flexDirection: "column" }}>
                  <label htmlFor={option.id} style={{ fontWeight: 500 }}>{option.name}</label>
                  <span style={{ fontSize: "12px", color: "#9a9aa3" }}>{option.status}</span>
                </div>
              </div>
            ))}
          </div>

          <div style={{ ...glassCard, gap: 0 }}>
            <span style={{ fontSize: "16px", fontWeight: 500, color: "#f4f4f5", letterSpacing: "-0.01em" }}>
              Model server
            </span>
            <div style={{ display: "flex", flexDirection: "column", gap: "10px", padding: "14px 0" }}>
              <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                <label htmlFor="s-address" style={{ fontWeight: 500 }}>Server address</label>
                <span style={{ fontSize: "13px", color: "#c9c9cf" }}>
                  For the face-swap and voice tests, and to set up live calls. Leave it empty to use this site&apos;s own server.
                </span>
              </div>
              <form
                noValidate
                onSubmit={(event) => {
                  event.preventDefault();
                  saveAddress();
                }}
                style={{ display: "flex", flexWrap: "wrap", gap: "10px", alignItems: "center" }}
              >
                <input
                  id="s-address"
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
              {addressNote ? <span style={{ fontSize: "13px", color: "#c9c9cf" }}>{addressNote}</span> : null}
              <span role="status" style={{ fontSize: "13px", color: "#c9c9cf" }}>
                {health}
              </span>
            </div>
          </div>
        </div>
      </div>
    </WebsiteShell>
  );
}
