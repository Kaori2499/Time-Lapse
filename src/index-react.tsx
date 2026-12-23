import "./polyfills";
import "./host-theme";
import "./i18n";
import "@bubblydoo/uxp-polyfills";
import "@bubblydoo/vite-uxp-plugin/runtime";
import * as React from "react";
import ReactDOM from "react-dom/client";

import { App } from "./app";

import "./app.css";

const mount = function mount() {
  const root = document.querySelector("#app");
  if (!root) {
    return;
  }

  ReactDOM.createRoot(root).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>
  );
};

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", mount);
} else {
  mount();
}
