import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";
import { installNavMemory } from "./lib/nav-memory";

// Before the router starts listening, so back/forward are told apart from links.
installNavMemory();

// Follow the system colour scheme: the token set under .dark takes over.
const media = window.matchMedia("(prefers-color-scheme: dark)");
const applyScheme = () => document.documentElement.classList.toggle("dark", media.matches);
applyScheme();
media.addEventListener("change", applyScheme);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
