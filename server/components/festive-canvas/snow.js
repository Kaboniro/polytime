// Shared by Festive.js and the snow drift (winter.js).
// Small deterministic "random" so the layout is the same on every visit.
export const rnd = (i, salt) => {
  const x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
};

export const FLAKE_INK = ["#7fb6e3", "#9f99ec", "#4fc9b8"]; // deeper sky, lavender, teal
// Snow caps and the footer drift: white, outlined in the deeper sky blue.
export const SNOW_FILL = "#ffffff";
export const SNOW_EDGE = "#8cc0ea";
export const SNOW_BAND = "#dcedfb"; // the sky-tinted underside of a drift
// The string of lights.
export const BULBS = ["#e63946", "#2a9d4b", "#f4c430", "#2f7fd6"];
