// Throwaway dev server for checking the engine in a real browser. Never part of the product.
//   npm run dev -w @dfd/dev           http, for this laptop
//   HTTPS=1 npm run dev -w @dfd/dev   https with a self-signed certificate, for a phone on the same Wi-Fi
// /api/... is passed to the model server on this laptop (port 8000, or DFD_SERVER), WebSocket rooms included,
// so a phone on the same Wi-Fi reaches the server through this page's own https address, with no tunnel.
import basicSsl from "@vitejs/plugin-basic-ssl";
import { createReadStream, existsSync, statSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { type Plugin, defineConfig } from "vite";

const root = fileURLToPath(new URL("..", import.meta.url));
const isolation = { "Cross-Origin-Opener-Policy": "same-origin", "Cross-Origin-Embedder-Policy": "require-corp" };
const types: Record<string, string> = { ".js": "text/javascript", ".task": "application/octet-stream", ".mjs": "text/javascript", ".wasm": "application/wasm", ".onnx": "application/octet-stream" };

// Serves the photo model from models/ and onnxruntime-web's runtime files from node_modules.
function projectFiles(): Plugin {
  const mounts: [string, string][] = [
    ["/models/", join(root, "models")],
    ["/ort/", join(root, "node_modules/onnxruntime-web/dist")],
    ["/mediapipe/", join(root, "node_modules/@mediapipe/tasks-vision/wasm")],
    ["/live-models/", join(root, "dev/models")],
  ];
  return {
    name: "dfd-project-files",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = (req.url ?? "").split("?")[0] ?? "";
        for (const [prefix, dir] of mounts) {
          if (!url.startsWith(prefix)) continue;
          const file = normalize(join(dir, url.slice(prefix.length)));
          if (!file.startsWith(dir) || !existsSync(file) || !statSync(file).isFile()) break;
          res.writeHead(200, { "Content-Type": types[extname(file)] ?? "application/octet-stream", ...isolation });
          createReadStream(file).pipe(res);
          return;
        }
        next();
      });
    },
  };
}

export default defineConfig({
  plugins: [projectFiles(), ...(process.env.HTTPS ? [basicSsl()] : [])],
  server: {
    headers: isolation,
    fs: { allow: [root] },
    proxy: {
      "/api": {
        target: process.env.DFD_SERVER ?? "http://127.0.0.1:8000",
        ws: true,
        rewrite: (path) => path.replace(/^\/api/, ""),
      },
    },
  },
  optimizeDeps: { exclude: ["onnxruntime-web"] },
  worker: { format: "es" },
});
