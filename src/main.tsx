import "@fontsource/titan-one";
import "@fontsource-variable/fredoka";
import "@fontsource/dm-mono/400.css";
import "@fontsource/dm-mono/500.css";
import { createRoot } from "react-dom/client";
import { App } from "./app.js";
import "./styles.css";

createRoot(document.getElementById("root")!).render(<App />);
