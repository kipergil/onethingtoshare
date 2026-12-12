/** Vercel serverless entrypoint. The app is built once per cold start and reused. */
import { createApp } from "../server/app.js";

const app = createApp();
export default app;
