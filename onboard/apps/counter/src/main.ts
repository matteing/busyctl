import manifest from "./appmeta/manifest.json";

type Input = { key: "encoder"; delta: number } |
  { key: "back" | "ok" | "start"; action: string };
declare function listen(type: "input", callback: (event: Input) => void): () => void;

let count = Number(localStorage.getItem("count")) || 0;
let drawing = false;
let dirty = false;

async function draw() {
  dirty = true;
  if (drawing) return;
  drawing = true;
  try {
    while (dirty) {
      dirty = false;
      const response = await fetch("http://localhost/api/display/draw", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          application_name: manifest.id,
          priority: 50,
          elements: [
            { id: "value", type: "text", text: String(count), x: 36, y: 8, align: "center", font: "small" },
            { id: "hint", display: "back", type: "text", text: "Turn wheel", x: 80, y: 40, align: "center", font: "small" }
          ]
        })
      });
      if (!response.ok) console.error("Draw returned " + response.status);
    }
  } catch (error) {
    console.error(String(error));
  } finally {
    drawing = false;
  }
}

const unbind = listen("input", event => {
  if (event.key === "encoder") {
    count += event.delta;
    void draw();
  } else if (event.key === "back" && event.action === "short") {
    localStorage.setItem("count", String(count));
    unbind();
  }
});
void draw();
