// One hue per research bin, in taxonomy order. Shared by the 3D ribbon and the swipe deck.
export const BIN_COLORS = [
  "#ffb86b", // perception
  "#ff9f7a", // spatial
  "#ff8fa3", // reasoning
  "#e59cff", // vla
  "#b5a8ff", // world
  "#8fb8ff", // wam
  "#7fd6ff", // data
  "#6fe3d0", // learning
  "#9be89a", // embodiment
  "#d8e67a", // systems
  "#ffd27a", // evaluation
];

/** Colour for the bin at taxonomy position `i`. Cycles if the taxonomy ever has more bins than colours. */
export function binColor(i: number): string {
  const n = BIN_COLORS.length;
  return BIN_COLORS[((Math.trunc(i) % n) + n) % n] ?? BIN_COLORS[0];
}

// Short labels for toasts and chips, keyed by taxonomy id (so a reordered or
// extended taxonomy never shows the wrong label). Unknown ids fall back to the full name.
const BIN_SHORT: Record<string, string> = {
  perception: "Perception",
  spatial: "Spatial grounding",
  reasoning: "Embodied reasoning",
  vla: "VLA architectures",
  world: "World models",
  wam: "World-action models",
  data: "Data engines",
  learning: "Policy learning & RL",
  embodiment: "Robot embodiments",
  systems: "Systems & deployment",
  evaluation: "Evaluation & safety",
};

export function binShort(id: string | undefined, fallback: string): string {
  return (id && BIN_SHORT[id]) || fallback;
}
