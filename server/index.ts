/** Local entrypoint: the API plus the SPA (Vite middleware in dev, dist/public in production). */
import "dotenv/config";
import express from "express";
import fs from "node:fs";
import path from "node:path";
import { createApp } from "./app.js";

const root = path.resolve(import.meta.dirname, "..");
const port = Number(process.env.PORT ?? 5000);
const isProd = process.env.NODE_ENV === "production";

async function main() {
  const app = createApp();

  if (isProd) {
    const dist = path.join(root, "dist/public");
    app.use(express.static(dist, { index: false, maxAge: "1h" }));
    app.get(/^(?!\/api\/).*/, (_req, res) => res.sendFile(path.join(dist, "index.html")));
  } else {
    const { createServer } = await import("vite");
    const vite = await createServer({
      configFile: path.join(root, "vite.config.ts"),
      server: { middlewareMode: true },
      appType: "custom",
    });
    app.use(vite.middlewares);
    app.get(/^(?!\/api\/).*/, async (req, res, next) => {
      try {
        const template = await fs.promises.readFile(path.join(root, "client/index.html"), "utf8");
        const html = await vite.transformIndexHtml(req.originalUrl, template);
        res.status(200).set("content-type", "text/html").end(html);
      } catch (err) {
        next(err);
      }
    });
  }

  app.listen(port, () => console.log(`One Thing to Share on http://localhost:${port}`));
}

main();
