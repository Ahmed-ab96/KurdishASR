// Loads the HTML partials that make up the page before the app boots.
const TOP_PARTIALS = ["welcome.html", "header.html"];
const MAIN_PARTIALS = [
  "models.html",
  "recorder.html",
  "controls.html",
  "transcript.html",
  "history.html",
  "footer.html",
];
const BOTTOM_PARTIALS = ["overlays.html"];
const ALL_PARTIALS = [...TOP_PARTIALS, ...MAIN_PARTIALS, ...BOTTOM_PARTIALS];

async function fetchPartials() {
  const responses = await Promise.all(
    ALL_PARTIALS.map((name) => fetch(new URL(`../partials/${name}`, import.meta.url))),
  );
  return Promise.all(
    responses.map((response, index) => {
      if (!response.ok) {
        throw new Error(`Could not load ${ALL_PARTIALS[index]} (${response.status})`);
      }
      return response.text();
    }),
  );
}

function replaceWithFragment(placeholder, html) {
  if (!placeholder) return;
  const template = document.createElement("template");
  template.innerHTML = html;
  placeholder.replaceWith(template.content);
}

export async function loadLayout() {
  const texts = await fetchPartials();
  const textFor = (name) => texts[ALL_PARTIALS.indexOf(name)];
  const join = (names) => names.map(textFor).join("\n");

  replaceWithFragment(document.getElementById("layoutTop"), join(TOP_PARTIALS));
  const main = document.getElementById("mainRoot");
  if (main) main.innerHTML = join(MAIN_PARTIALS);
  replaceWithFragment(document.getElementById("layoutBottom"), join(BOTTOM_PARTIALS));
}
