import { createRoot } from "react-dom/client";
import "@fontsource/cinzel/600.css";
import "@fontsource/inter/400.css";
import { Minimap } from "../hud/Minimap";
import { roadFromRect, type MinimapPlace, type MinimapSource } from "../hud/minimapSource";

// Mirrors world/layout.ts: a 16 m square at the origin and four 4 m roads.
const PAVED = [
  { x1: -8, z1: -8, x2: 8, z2: 8 },
  { x1: -2, z1: -14, x2: 2, z2: -8 },
  { x1: -2, z1: 8, x2: 2, z2: 26 },
  { x1: -26, z1: -2, x2: -8, z2: 2 },
  { x1: 8, z1: -2, x2: 26, z2: 2 },
];
const ROADS = PAVED.map(roadFromRect);

const PLACES: MinimapPlace[] = [
  { id: "town-hall", label: "Town Hall", x: 0, z: -18, state: "done" },
  { id: "welcome-inn", label: "Welcome Inn", x: -15, z: -12, state: "done" },
  { id: "records-office", label: "Records Office", x: 15, z: -12, state: "active" },
  { id: "keymakers-guild", label: "Keymakers' Guild", x: -16, z: 9, state: "available" },
  { id: "archives", label: "Archives", x: 16, z: 9, state: "available" },
  { id: "power-station", label: "Power Station", x: -9, z: 19, state: "locked" },
  { id: "watchtower", label: "Watchtower", x: 9, z: 19, state: "locked" },
];

const CIRCLE_M = 11;
const TURN_RAD_PER_S = 0.35;
// ?at=<seconds> freezes the walk, for repeatable screenshots.
const frozenAt = new URLSearchParams(location.search).get("at");

function townSource(bounds: number): MinimapSource {
  return {
    bounds,
    player() {
      const a = (frozenAt === null ? performance.now() / 1000 : Number(frozenAt)) * TURN_RAD_PER_S;
      // Clockwise round the square from due north, so the walking direction is a quarter turn past `a`.
      return { x: CIRCLE_M * Math.sin(a), z: -CIRCLE_M * Math.cos(a), heading: a + Math.PI / 2 };
    },
    places: () => PLACES,
    roads: () => ROADS,
  };
}

const hudSource = townSource(30);
const closeSource = townSource(18);

function Demo() {
  return (
    <>
      <Minimap source={hudSource} />
      <main className="demo">
        <section>
          <h1>Minimap</h1>
          <p>Top right: the HUD map at 200 px, the whole town (bounds 30 m).</p>
          <p>Hover a marker for its name. The player walks a circle round the square.</p>
        </section>
        <figure>
          <Minimap source={closeSource} size={280} />
          <figcaption>280 px, bounds 18 m: places past the edge pin to the rim.</figcaption>
        </figure>
      </main>
    </>
  );
}

createRoot(document.getElementById("root")!).render(<Demo />);
