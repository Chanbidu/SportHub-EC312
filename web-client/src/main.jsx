import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";

import Web from "./web.jsx";

import { ThemeProvider } from "./context/ThemeContext.jsx";

import "./styles/theme.css";
import "./index.css";

/* ============================================================
   SportHub Application Bootstrap
   ============================================================ */

const rootElement = document.getElementById("root");

if (!rootElement) {
  throw new Error("SportHub: Không tìm thấy phần tử #root trong index.html");
}

ReactDOM.createRoot(rootElement).render(
  <React.StrictMode>
    <BrowserRouter>
      <ThemeProvider>
        <Web />
      </ThemeProvider>
    </BrowserRouter>
  </React.StrictMode>,
);
