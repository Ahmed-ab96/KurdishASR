import { loadLayout } from "./src/layout.js";

await loadLayout();
const { boot } = await import("./src/boot.js");
boot();
