"use client";

import { DEFAULT_NAME, PROFILE_EVENT, profileName } from "@/lib/profile";
import { matchFingerprint, savedCheckLines, type SavedCheckLine } from "@/lib/savedCheckLines";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode, type RefObject } from "react";

export type WebsiteNavKey =
  | "dashboard"
  | "check-file"
  | "check-person"
  | "check-caller"
  | "check-said"
  | "checks"
  | "reports"
  | "models"
  | "help"
  | "settings"
  | "profile";

const activeNavStyle = {
  color: "#ffffff",
  background: "linear-gradient(180deg, rgba(255,255,255,.13), rgba(255,255,255,.04))",
  border: "1px solid rgba(255,255,255,.14)",
  boxShadow: "0 0 24px rgba(255,255,255,.08), inset 0 1px 0 rgba(255,255,255,.12)",
  borderRadius: "999px",
} as const;

export function WebsiteShell({
  active,
  topNotice,
  children,
}: {
  active: WebsiteNavKey;
  topNotice?: string;
  children: ReactNode;
}) {
  return (
    <div
      style={{
        display: "flex",
        height: "100vh",
        overflow: "hidden",
        background: "#000000",
        color: "#f4f4f5",
        fontFamily: "var(--font-geist), 'Geist', system-ui, sans-serif",
        fontSize: "14px",
        lineHeight: 1.45,
      }}
    >
      <nav
        className="nav"
        aria-label="Main"
        style={{
          flex: "0 0 256px",
          width: "256px",
          height: "100vh",
          overflowY: "auto",
          overscrollBehavior: "contain",
          zIndex: 40,
          boxSizing: "border-box",
          padding: "20px 16px",
          borderRight: "1px solid rgba(255,255,255,.1)",
          background: "rgba(10,10,11,.88)",
          backdropFilter: "blur(24px)",
          WebkitBackdropFilter: "blur(24px)",
          display: "flex",
          flexDirection: "column",
          gap: "20px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "12px", padding: "0 8px" }}>
          <div
            aria-hidden="true"
            style={{
              width: "40px",
              height: "40px",
              borderRadius: "12px",
              background: "linear-gradient(145deg, #2a2a2d, #101011)",
              border: "1px solid rgba(255,255,255,.12)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <svg viewBox="0 0 120 120" aria-hidden="true" style={{ width: "26px", height: "26px", flex: "none" }}>
              <circle cx="60" cy="60" r="40" fill="none" stroke="#ffffff" strokeWidth="8" />
              <rect
                x="2"
                y="49"
                width="116"
                height="22"
                rx="11"
                fill="#FFC21A"
                stroke="#1a1a1c"
                strokeWidth="6"
                transform="rotate(-28 60 60)"
              />
            </svg>
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <span style={{ fontSize: "16px", fontWeight: 600 }}>MORPHEUS</span>
            <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Heart Pirates</span>
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
          <span style={{ fontSize: "12px", color: "#9a9aa3", padding: "0 14px 8px" }}>Overview</span>
          <Link href="/" aria-current={active === "dashboard" ? "page" : undefined} style={active === "dashboard" ? activeNavStyle : undefined}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6h-6v6H5a1 1 0 0 1-1-1z" />
            </svg>
            Dashboard
          </Link>
          <Link href="/check-file" aria-current={active === "check-file" ? "page" : undefined} style={active === "check-file" ? activeNavStyle : undefined}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M14 3H7a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1V7zM14 3v4h4" />
            </svg>
            Check a file
          </Link>
          <Link href="/check-person" aria-current={active === "check-person" ? "page" : undefined} style={active === "check-person" ? activeNavStyle : undefined}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="12" cy="8" r="4" />
              <path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" />
            </svg>
            Check a person
          </Link>
          <Link href="/check-caller" aria-current={active === "check-caller" ? "page" : undefined} style={active === "check-caller" ? activeNavStyle : undefined}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a1 1 0 0 1-1 1A15 15 0 0 1 4 5a1 1 0 0 1 1-1z" />
            </svg>
            Check a caller
          </Link>
          <Link href="/check-said" aria-current={active === "check-said" ? "page" : undefined} style={active === "check-said" ? activeNavStyle : undefined}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M4 5h16v11H10l-5 4v-4H4zM8 9h8M8 12h5" />
            </svg>
            Check what was said
          </Link>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
          <span style={{ fontSize: "12px", color: "#9a9aa3", padding: "0 14px 8px" }}>Records</span>
          <Link href="/checks" aria-current={active === "checks" ? "page" : undefined} style={active === "checks" ? activeNavStyle : undefined}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M4 6h16M4 12h16M4 18h10" />
            </svg>
            Checks
          </Link>
          <Link href="/reports" aria-current={active === "reports" ? "page" : undefined} style={active === "reports" ? activeNavStyle : undefined}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M7 3h10a1 1 0 0 1 1 1v17l-6-3-6 3V4a1 1 0 0 1 1-1z" />
            </svg>
            Reports
          </Link>
          <Link href="/models" aria-current={active === "models" ? "page" : undefined} style={active === "models" ? activeNavStyle : undefined}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M4 18l5-6 4 3 7-9" />
            </svg>
            Models
          </Link>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "4px", marginTop: "auto" }}>
          <Link href="/help" aria-current={active === "help" ? "page" : undefined} style={active === "help" ? activeNavStyle : undefined}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="12" cy="12" r="9" />
              <path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 1-1 1.7M12 17h.01" />
            </svg>
            Help
          </Link>
          <Link href="/settings" aria-current={active === "settings" ? "page" : undefined} style={active === "settings" ? activeNavStyle : undefined}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="12" cy="12" r="3" />
              <path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1" />
            </svg>
            Settings
          </Link>
          <div style={{ padding: "8px 0 0", marginTop: "12px", borderTop: "1px solid rgba(255,255,255,.07)" }}>
            <UserChip active={active === "profile"} />
          </div>
        </div>
      </nav>

      <main
        id="top"
        style={{
          flex: 1,
          minWidth: 0,
          height: "100vh",
          overflowY: "auto",
          overscrollBehavior: "contain",
          boxSizing: "border-box",
          padding: "20px 28px 40px",
          display: "flex",
          flexDirection: "column",
          gap: "28px",
        }}
      >
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "12px" }}>
          <FingerprintSearch />
          {topNotice ? (
            <span
              style={{
                marginLeft: "auto",
                display: "inline-flex",
                alignItems: "center",
                gap: "8px",
                padding: "8px 14px",
                borderRadius: "999px",
                border: "1px dashed rgba(255,201,64,.55)",
                color: "#FFC940",
                fontSize: "13px",
              }}
            >
              {topNotice}
            </span>
          ) : (
            <span style={{ marginLeft: "auto" }} />
          )}
          <AlertsButton />
        </div>

        {children}
      </main>
    </div>
  );
}

/** The drawers under the search box and the bell: the glass card look, on the sidebar's dark glass so text stays readable. */
const drawerStyle = {
  position: "absolute" as const,
  top: "calc(100% + 8px)",
  zIndex: 50,
  boxSizing: "border-box" as const,
  borderRadius: "16px",
  background: "rgba(10,10,11,.88)",
  border: "1px solid rgba(255,255,255,.12)",
  backdropFilter: "blur(24px)",
  WebkitBackdropFilter: "blur(24px)",
  boxShadow: "inset 0 1px 0 rgba(255,255,255,.1), 0 12px 40px rgba(0,0,0,.35)",
  padding: "8px",
  display: "flex",
  flexDirection: "column" as const,
  gap: "2px",
  maxHeight: "360px",
  overflowY: "auto" as const,
};

const drawerNote = { fontSize: "12px", color: "#9a9aa3", padding: "8px 10px" } as const;
const drawerRow = { display: "flex", flexDirection: "column" as const, gap: "2px", padding: "10px", borderRadius: "12px", color: "#f4f4f5" };
const mono = "var(--font-geist-mono), 'Geist Mono', ui-monospace, monospace";

/** Opens a saved report. On /reports itself a full load is used, because that page reads the id once when it opens. */
function useOpenReport(): (href: string) => void {
  const router = useRouter();
  const pathname = usePathname();
  return (href: string) => {
    if (pathname === "/reports") window.location.assign(href);
    else router.push(href);
  };
}

/** Closes a drawer on a press outside `wrap` and on Escape. */
function useDismiss(open: boolean, wrap: RefObject<HTMLDivElement | null>, close: () => void): void {
  const latestClose = useRef(close);
  latestClose.current = close;
  useEffect(() => {
    if (!open) return;
    const onDown = (event: PointerEvent) => {
      if (wrap.current && !wrap.current.contains(event.target as Node)) latestClose.current();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") latestClose.current();
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, wrap]);
}

/** The sidebar's user chip. Opens /profile. The name is kept on this device only (src/lib/profile.ts). */
function UserChip({ active }: { active: boolean }) {
  const [name, setName] = useState(DEFAULT_NAME);
  useEffect(() => {
    const read = () => setName(profileName());
    read();
    window.addEventListener(PROFILE_EVENT, read);
    window.addEventListener("storage", read);
    return () => {
      window.removeEventListener(PROFILE_EVENT, read);
      window.removeEventListener("storage", read);
    };
  }, []);
  return (
    <Link
      href="/profile"
      aria-current={active ? "page" : undefined}
      aria-label={`Your profile: ${name}`}
      style={{ ...(active ? activeNavStyle : {}), padding: "8px", color: "#f4f4f5" }}
    >
      <div
        aria-hidden="true"
        style={{
          width: "36px",
          height: "36px",
          borderRadius: "50%",
          background: "#1c1c1f",
          border: "1px solid rgba(255,255,255,.12)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: "13px",
          fontWeight: 600,
          flex: "none",
        }}
      >
        {name.charAt(0).toUpperCase()}
      </div>
      <div style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
        <span style={{ fontWeight: 500, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{name}</span>
        <span style={{ fontSize: "12px", color: "#9a9aa3" }}>Build lead</span>
      </div>
    </Link>
  );
}

/**
 * The top bar's search. On focus it lists the fingerprints of the checks saved on this device, newest first, and
 * narrows them as you type. Choosing one opens its report. Only real saved checks are listed, never examples.
 */
function FingerprintSearch() {
  const openReport = useOpenReport();
  const wrap = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [lines, setLines] = useState<SavedCheckLine[]>([]);
  const [anySaved, setAnySaved] = useState(false);
  const [active, setActive] = useState(-1);
  useDismiss(open, wrap, () => setOpen(false));

  const withPrint = lines.filter((line) => line.sha256);
  const matches = withPrint.filter((line) => matchFingerprint(line.sha256 ?? "", query));
  const show = () => {
    const all = savedCheckLines();
    setLines(all);
    setAnySaved(all.length > 0);
    setActive(-1);
    setOpen(true);
  };
  const choose = (line: SavedCheckLine) => {
    setOpen(false);
    setQuery("");
    openReport(line.href);
  };
  const optionId = (i: number) => `search-option-${i}`;

  const onKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape") {
      if (open) {
        event.preventDefault(); // close the drawer, keep what was typed
        setOpen(false);
      }
      return;
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) {
        show();
        return;
      }
      if (matches.length === 0) return;
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActive((i) => (i < 0 ? (step > 0 ? 0 : matches.length - 1) : (i + step + matches.length) % matches.length));
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      const pick = matches[active >= 0 ? active : 0];
      if (open && pick) choose(pick);
    }
  };

  const empty = !anySaved
    ? "No checks saved on this device yet. Check a file and its fingerprint appears here."
    : withPrint.length === 0
      ? "No saved check has a file fingerprint. A live check has no file."
      : matches.length === 0
        ? "No saved check has this fingerprint."
        : null;

  return (
    <div ref={wrap} style={{ flex: "1 1 260px", maxWidth: "380px", position: "relative", zIndex: 45 }}>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: "10px",
          padding: "0 14px",
          height: "44px",
          boxSizing: "border-box",
          borderRadius: "12px",
          background: "rgba(255,255,255,.05)",
          border: "1px solid rgba(255,255,255,.12)",
          backdropFilter: "blur(18px)",
          WebkitBackdropFilter: "blur(18px)",
          color: "#9a9aa3",
        }}
      >
        <svg className="ico" viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="11" cy="11" r="6.5" />
          <path d="M16 16l4 4" />
        </svg>
        <input
          id="search"
          type="search"
          role="combobox"
          aria-label="Search by file fingerprint"
          aria-expanded={open}
          aria-controls="search-drawer"
          aria-autocomplete="list"
          aria-activedescendant={open && active >= 0 && matches[active] ? optionId(active) : undefined}
          autoComplete="off"
          spellCheck={false}
          placeholder="Search by file fingerprint"
          value={query}
          onFocus={() => {
            if (!open) show();
          }}
          onClick={() => {
            if (!open) show();
          }}
          onChange={(event) => {
            setQuery(event.target.value);
            setActive(-1);
            if (!open) show();
          }}
          onKeyDown={onKeyDown}
          onBlur={(event) => {
            if (!wrap.current?.contains(event.relatedTarget as Node | null)) setOpen(false);
          }}
          style={{
            flex: 1,
            minWidth: 0,
            background: "transparent",
            border: 0,
            color: "#f4f4f5",
            font: "inherit",
            height: "40px",
          }}
        />
      </div>
      {open ? (
        <div id="search-drawer" style={{ ...drawerStyle, left: 0, width: "max(100%, 340px)" }}>
          <span style={drawerNote}>{empty ?? "Checks saved on this device, newest first"}</span>
          {empty ? null : (
            <ul role="listbox" aria-label="Saved checks by fingerprint" style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: "2px" }}>
              {matches.map((line, i) => (
                <li
                  key={line.id}
                  id={optionId(i)}
                  role="option"
                  aria-selected={i === active}
                  onPointerDown={(event) => event.preventDefault()}
                  onPointerEnter={() => setActive(i)}
                  onClick={() => choose(line)}
                  style={{ ...drawerRow, cursor: "pointer", background: i === active ? "rgba(255,255,255,.06)" : "transparent" }}
                >
                  <span style={{ fontFamily: mono, fontSize: "13px", fontWeight: 500 }}>
                    {line.sha256 ? `${line.sha256.slice(0, 8)}…${line.sha256.slice(-8)}` : ""}
                  </span>
                  <span style={{ fontSize: "12px", color: "#9a9aa3" }}>
                    <span style={{ color: line.answerColor }}>{line.answer}</span> · {line.title}, {line.when}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
    </div>
  );
}

const SHOWN_ALERTS = 6;

/** The bell: a drawer with the latest checks saved on this device, each linking to its report. Real checks only. */
function AlertsButton() {
  const openReport = useOpenReport();
  const wrap = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [lines, setLines] = useState<SavedCheckLine[]>([]);
  useDismiss(open, wrap, () => {
    setOpen(false);
    if (wrap.current?.contains(document.activeElement)) button.current?.focus();
  });
  const toggle = () => {
    if (open) {
      setOpen(false);
      return;
    }
    setLines(savedCheckLines());
    setOpen(true);
  };
  const shown = lines.slice(0, SHOWN_ALERTS);

  return (
    <div ref={wrap} style={{ position: "relative", zIndex: 45, flex: "none" }}>
      <button
        ref={button}
        className="ib"
        type="button"
        aria-label="Alerts"
        aria-expanded={open}
        aria-controls="alerts-drawer"
        onClick={toggle}
        style={{
          width: "44px",
          height: "44px",
          borderRadius: "50%",
          background: "rgba(255,255,255,.06)",
          backdropFilter: "blur(18px)",
          WebkitBackdropFilter: "blur(18px)",
          border: "1px solid rgba(255,255,255,.12)",
          color: "#f4f4f5",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <svg className="ico" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20a2 2 0 0 0 4 0" />
        </svg>
      </button>
      {open ? (
        <div id="alerts-drawer" role="region" aria-label="Notifications" style={{ ...drawerStyle, right: 0, width: "340px", maxWidth: "calc(100vw - 40px)" }}>
          {shown.length === 0 ? (
            <span style={drawerNote}>No notifications yet. Finished checks appear here.</span>
          ) : (
            <>
              <span style={drawerNote}>Finished checks on this device</span>
              {shown.map((line) => (
                <a
                  key={line.id}
                  href={line.href}
                  className="chip"
                  onClick={(event) => {
                    event.preventDefault();
                    setOpen(false);
                    openReport(line.href);
                  }}
                  style={drawerRow}
                >
                  <span style={{ fontWeight: 500 }}>
                    {line.title}: <span style={{ color: line.answerColor }}>{line.answer}</span>
                  </span>
                  <span style={{ fontSize: "12px", color: "#9a9aa3" }}>{line.when}</span>
                </a>
              ))}
              <Link href="/checks" onClick={() => setOpen(false)} style={{ ...drawerNote, color: "#b4b4bb" }}>
                {lines.length > SHOWN_ALERTS ? `See all ${lines.length} checks` : "See all checks"}
              </Link>
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}
