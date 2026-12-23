// HTTPS front for the website, so a phone on the same Wi-Fi can use its camera (a phone only allows that over HTTPS).
// It passes every request, WebSockets included, to the site running on this laptop, and prints the address to open.
//
//   node dev/phone-https.mjs [sitePort=3300] [httpsPort=3443]
//
// The address uses the laptop's network name (for example https://pop-os.local:3443), which stays the same when the
// laptop's IP address changes. The certificate is made here with openssl and kept in ~/.cache/dfd-phone, never in git.
// It is self-made, so each browser shows a warning once: choose Advanced, then Proceed.
//
// With an Android phone on a USB cable (USB debugging on, adb installed) links open on the phone by themselves:
// the phone screens when this starts, and the call link as soon as the laptop presses "Start the call".
import { execFile, execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import http from "node:http";
import https from "node:https";
import net from "node:net";
import os from "node:os";
import path from "node:path";

const SITE = { host: "127.0.0.1", port: Number(process.argv[2] ?? 3300) };
const PORT = Number(process.argv[3] ?? 3443);
const name = `${os.hostname().toLowerCase()}.local`;
const ips = Object.values(os.networkInterfaces()).flat()
  .filter((a) => a && a.family === "IPv4" && !a.internal && !a.address.startsWith("172.17.")).map((a) => a.address);

// One certificate for the name and today's addresses. Made again when an address is new or it is a month old.
const dir = path.join(os.homedir(), ".cache", "dfd-phone");
mkdirSync(dir, { recursive: true });
const key = path.join(dir, "key.pem"), cert = path.join(dir, "cert.pem"), made = path.join(dir, "made.json");
const wanted = { names: [name, "localhost"], ips: [...ips, "127.0.0.1"].sort() };
const have = existsSync(made) && existsSync(key) && existsSync(cert) ? JSON.parse(readFileSync(made, "utf8")) : null;
const fresh = have && Date.now() - have.at < 25 * 24 * 3600 * 1000 && wanted.ips.every((ip) => have.ips.includes(ip));
if (!fresh) {
  const san = [...wanted.names.map((n) => `DNS:${n}`), ...wanted.ips.map((ip) => `IP:${ip}`)].join(",");
  execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-keyout", key, "-out", cert, "-days", "30",
    "-subj", `/CN=${name}`, "-addext", `subjectAltName=${san}`], { stdio: "ignore" });
  writeFileSync(made, JSON.stringify({ at: Date.now(), ...wanted }));
}

// --- Opening links on a phone over USB (adb). Without a phone attached, none of this does anything. ---
const phoneAttached = () => {
  try {
    const out = execFileSync("adb", ["devices"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 4000 });
    return out.split("\n").slice(1).some((line) => /\tdevice\s*$/.test(line));
  } catch {
    return false; // adb is not installed
  }
};
/** Opens one of our own https links in the phone's browser. Anything else is refused. */
function openOnPhone(url, what) {
  if (!/^https:\/\/[A-Za-z0-9.-]+:\d+\/[A-Za-z0-9/_-]*(#join=[A-Za-z0-9_-]+)?$/.test(url) || !phoneAttached()) return;
  execFile("adb", ["shell", "am", "start", "-a", "android.intent.action.VIEW", "-d", `'${url}'`], { timeout: 8000 }, (error) => {
    console.log(error ? `Could not open ${what} on the phone (is the screen unlocked?).` : `Opened ${what} on the phone.`);
  });
}
const ROOM = /^\/api\/room\/([A-Za-z0-9_-]{8,64})(?:[?]|$)/;
const sentRooms = new Set();
const fromThisLaptop = (address = "") => ["127.0.0.1", "::1", ...ips].includes(address.replace(/^::ffff:/, ""));

const server = https.createServer({ key: readFileSync(key), cert: readFileSync(cert) }, (req, res) => {
  const up = http.request({ ...SITE, method: req.method, path: req.url, headers: { ...req.headers, "x-forwarded-proto": "https" } }, (r) => {
    res.writeHead(r.statusCode ?? 502, r.headers);
    r.pipe(res);
  });
  up.on("error", () => {
    if (!res.headersSent) res.writeHead(502, { "content-type": "text/plain" });
    res.end(`The website is not running on port ${SITE.port}. Start it first.`);
  });
  req.pipe(up);
});
server.on("upgrade", (req, socket, head) => {
  // The laptop opened a call room ("Start the call"): send the phone the link to join it. Once per room, and only
  // when the laptop is the one checking, so a phone that starts its own call is not sent its own link.
  const room = ROOM.exec(req.url ?? "");
  const host = String(req.headers.host ?? "");
  if (room && !sentRooms.has(room[1]) && fromThisLaptop(req.socket.remoteAddress) && [name, "localhost", "127.0.0.1", ...ips].some((h) => host === `${h}:${PORT}`)) {
    sentRooms.add(room[1]);
    // A link made with the laptop's network name would not open on the phone: send it by address instead.
    const phoneHost = host.startsWith(name) && ips[0] ? `${ips[0]}:${PORT}` : host;
    openOnPhone(`https://${phoneHost}/m/person#join=${room[1]}`, "the call link");
  } else if (room) {
    sentRooms.add(room[1]);
  }
  const up = net.connect(SITE.port, SITE.host, () => {
    up.write(`${req.method} ${req.url} HTTP/1.1\r\n${Object.entries(req.headers).map(([k, v]) => `${k}: ${v}`).join("\r\n")}\r\n\r\n`);
    if (head.length) up.write(head);
    socket.pipe(up);
    up.pipe(socket);
  });
  const end = () => { socket.destroy(); up.destroy(); };
  up.on("error", end);
  socket.on("error", end);
});
server.on("error", (error) => { console.error(`Could not open port ${PORT}: ${error.message}`); process.exit(1); });
server.listen(PORT, "0.0.0.0", () => {
  console.log(`\nOpen this on the laptop (the phone gets its link from the "Copy link" button):`);
  for (const ip of ips) console.log(`  https://${ip}:${PORT}/check-person`);
  console.log(`(https://${name}:${PORT} also works on the laptop, but Chrome on Android cannot look that name up.)`);
  console.log(`\nBoth devices must be on the same Wi-Fi. Each browser shows a certificate warning once: Advanced, then Proceed.`);
  console.log(`If the phone cannot open the page at all: sudo ufw allow ${PORT}/tcp\n`);
  if (phoneAttached()) {
    // Over the cable the phone can reach this laptop as "localhost", an address that never changes.
    for (const port of [PORT, SITE.port]) {
      try { execFileSync("adb", ["reverse", `tcp:${port}`, `tcp:${port}`], { stdio: "ignore", timeout: 5000 }); } catch { /* links by IP still work */ }
    }
    console.log(`A phone is attached by USB: links open on it by themselves.`);
    console.log(`With the cable in, you can also use an address that never changes, on the laptop:`);
    console.log(`  https://localhost:${PORT}/check-person\n`);
    console.log(`To install the app on the phone (full screen, no browser bars), with the cable in, open on the phone:`);
    console.log(`  http://localhost:${SITE.port}/m     then Chrome's menu, "Install app" or "Add to Home screen".`);
    console.log(`An app installed this way opens only while the cable is in. A public https address installs for good.\n`);
    openOnPhone(`https://${ips[0] ?? "localhost"}:${PORT}/m`, "the phone screens");
  } else {
    console.log(`Tip: attach an Android phone by USB with USB debugging on, and the call link opens on it by itself.\n`);
  }
});
