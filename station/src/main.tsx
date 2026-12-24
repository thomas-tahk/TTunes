import { createRoot } from "react-dom/client";
import { App } from "./listener/App.tsx";
import "./listener/themes/layout.css";
import "./listener/themes/afterglow.css";
import "./listener/themes/afterglow-panels.css";
import "./listener/themes/theset.css";
import "./listener/themes/states.css";
import "./listener/themes/motion.css";

createRoot(document.getElementById("root")!).render(<App />);
