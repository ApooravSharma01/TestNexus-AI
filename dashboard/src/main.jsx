import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { App } from "./App.jsx";
import { loadPack } from "./pack.js";
import "./styles/index.css";

// The demo build answers API calls from a recorded snapshot instead of a server.
const demo = import.meta.env.VITE_DEMO === "true";

(demo ? import("./demo/read-only-demo.js") : Promise.resolve())
  .then(() => loadPack())
  .then(() => {
    createRoot(document.getElementById("root")).render(
      <StrictMode>
        {demo && (
          <p role="note" style={{ margin: 0, padding: "8px 16px", background: "#eef2ff", color: "#3730a3", fontSize: 14, textAlign: "center" }}>
            Read-only demo with recorded data. Clone the repository and run it locally to start runs.
          </p>
        )}
        <App />
      </StrictMode>
    );
  });
