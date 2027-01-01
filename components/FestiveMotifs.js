// Flat little illustrations used by the seasonal scenes (FestiveScenes.js).

const INK = "#1b2430";
const K_RED = "#c8202f";
const K_GREEN = "#1f7a3d";
const GOLD = "#f4c430";

// Every motif is drawn in a 24x24 box. Standing ones touch the bottom edge,
// so they sit properly on cards and on the footer. `c` recolours some.
const M = {
  heart: ({ c = "#ef5b7b" }) => <path d="M12 21 C4 15 2 11 2 7.8 A5 5 0 0 1 12 6 A5 5 0 0 1 22 7.8 C22 11 20 15 12 21Z" fill={c} />,
  letter: () => (
    <>
      <rect x="2" y="8" width="20" height="16" rx="2" fill="#f9c6d8" />
      <path d="M2.5 9 L12 17.5 L21.5 9" fill="none" stroke="#d9537a" strokeWidth="1.4" strokeLinejoin="round" />
      <path d="M12 20 C8.5 17.5 8 16 8 14.8 A2.1 2.1 0 0 1 12 14 A2.1 2.1 0 0 1 16 14.8 C16 16 15.5 17.5 12 20Z" fill="#d92f5b" />
    </>
  ),
  rose: ({ c = "#d92f5b" }) => (
    <>
      <path d="M12 11 V24" stroke="#3b9b5f" strokeWidth="1.8" />
      <path d="M12 19 C8 19 6.5 17 6 14.5 C9.5 14.5 11.5 16 12 19Z M12 21.5 C16 21.5 17.5 19.5 18 17 C14.5 17 12.5 18.5 12 21.5Z" fill="#3b9b5f" />
      <path d="M6 4 C8 4.5 9 2 12 1.5 C15 2 16 4.5 18 4 C19 9 16 13 12 13 C8 13 5 9 6 4Z" fill={c} />
      <path d="M8.5 6 C10 9 14 9 15.5 6 M10.5 4.5 C11 6 13 6 13.5 4.5" fill="none" stroke="#fff" strokeOpacity=".65" strokeWidth="1.1" strokeLinecap="round" />
    </>
  ),
  crescent: ({ c = GOLD }) => <path d="M16 2.5 A10 10 0 1 0 21.5 15.5 A8 8 0 1 1 16 2.5Z" fill={c} />,
  star: ({ c = GOLD }) => <path d="M12 2 L14.8 8.6 L22 9.3 L16.6 14 L18.2 21 L12 17.3 L5.8 21 L7.4 14 L2 9.3 L9.2 8.6Z" fill={c} />,
  lantern: ({ c = "#14b8a6" }) => (
    <>
      <path d="M12 0 V3" stroke="#a97b12" strokeWidth="1.4" />
      <path d="M7 7 C7 4 10 4 12 2.5 C14 4 17 4 17 7Z" fill="#d9a520" />
      <path d="M6 7 H18 L19.5 13 L17 20 H7 L4.5 13Z" fill={c} />
      <path d="M12 9 C14.5 11.5 14.5 16 12 18 C9.5 16 9.5 11.5 12 9Z" fill="#fff0b3" />
      <rect x="6.5" y="20" width="11" height="2.4" rx="1" fill="#d9a520" />
    </>
  ),
  mosque: () => (
    <>
      <path d="M1.5 24 V9 L3 6 L4.5 9 V24Z M19.5 24 V9 L21 6 L22.5 9 V24Z" fill="#0f8f82" />
      <path d="M5.5 24 V15 H18.5 V24Z" fill="#14b8a6" />
      <path d="M6.5 15 C6 10.5 10 9.5 12 6 C14 9.5 18 10.5 17.5 15Z" fill={GOLD} />
      <path d="M12 2.5 V6.5" stroke="#a97b12" strokeWidth="1" />
      <path d="M10 24 V20 C10 18.5 11 18 12 17 C13 18 14 18.5 14 20 V24Z" fill="#0b5f57" />
    </>
  ),
  sheep: () => (
    <>
      <path d="M8 18 V24 M11 18 V24 M15 18 V24 M18 18 V24" stroke={INK} strokeWidth="1.7" />
      <g fill="#fff" stroke="#b9c3cf" strokeWidth=".9">
        <path d="M7.5 19.5 A3.5 3.5 0 0 1 6 13.5 A3.6 3.6 0 0 1 10 9.5 A4 4 0 0 1 16.5 9.5 A3.6 3.6 0 0 1 21 13.5 A3.4 3.4 0 0 1 19 19.5 Z" />
      </g>
      <path d="M2.5 11.5 C2.5 9.5 7.5 9 7.5 12 C7.5 15.5 6.5 17 5 17 C3.5 17 2.5 14 2.5 11.5Z" fill={INK} />
      <circle cx="4.3" cy="12.6" r=".7" fill="#fff" />
    </>
  ),
  egg: ({ c = "#c9c6f7", d = "#8f88ea" }) => (
    <>
      <path d="M12 2 C16.5 2 20 10 20 15.5 A8 8.5 0 0 1 4 15.5 C4 10 7.5 2 12 2Z" fill={c} />
      <path d="M5 11.5 L7.3 9.5 L9.7 11.5 L12 9.5 L14.3 11.5 L16.7 9.5 L19 11.5" fill="none" stroke={d} strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M4.3 17.5 H19.7" stroke="#fff" strokeWidth="1.6" />
      <g fill={d}><circle cx="8" cy="14.5" r="1" /><circle cx="12" cy="14.5" r="1" /><circle cx="16" cy="14.5" r="1" /></g>
    </>
  ),
  bunny: () => (
    <>
      <g fill="#fff" stroke="#b9a7b4" strokeWidth=".9">
        <ellipse cx="8.5" cy="6" rx="2.5" ry="6" transform="rotate(-8 8.5 6)" />
        <ellipse cx="15.5" cy="6" rx="2.5" ry="6" transform="rotate(8 15.5 6)" />
        <path d="M4 23.5 C3.5 14 7 10.5 12 10.5 C17 10.5 20.5 14 20 23.5Z" />
      </g>
      <ellipse cx="8.5" cy="6" rx="1.1" ry="4" transform="rotate(-8 8.5 6)" fill="#f9c6d8" />
      <ellipse cx="15.5" cy="6" rx="1.1" ry="4" transform="rotate(8 15.5 6)" fill="#f9c6d8" />
      <circle cx="9" cy="16" r="1.1" fill={INK} /><circle cx="15" cy="16" r="1.1" fill={INK} />
      <path d="M10.8 18 H13.2 L12 19.4Z" fill="#ef5b7b" />
    </>
  ),
  chick: () => (
    <>
      <path d="M9.5 21 V24 M14.5 21 V24" stroke="#e08a1e" strokeWidth="1.5" />
      <circle cx="12" cy="15" r="7.5" fill="#f9d94a" />
      <circle cx="12" cy="8" r="5" fill="#f9d94a" />
      <path d="M10.7 9 H13.3 L12 11.2Z" fill="#e08a1e" />
      <circle cx="9.8" cy="7.6" r=".9" fill={INK} /><circle cx="14.2" cy="7.6" r=".9" fill={INK} />
      <path d="M5 14 C6.5 18 9 18 9.5 15Z M19 14 C17.5 18 15 18 14.5 15Z" fill="#eebf25" />
    </>
  ),
  tulip: ({ c = "#f08bb4" }) => (
    <>
      <path d="M12 11 V24" stroke="#3b9b5f" strokeWidth="1.8" />
      <path d="M12 23 C7.5 22 6 18 6.5 14.5 C10 16 12 19 12 23Z M12 23 C16.5 22 18 18 17.5 14.5 C14 16 12 19 12 23Z" fill="#5cb87c" />
      <path d="M6.5 2 L9.5 5 L12 1.5 L14.5 5 L17.5 2 C18.5 8 17 12 12 12 C7 12 5.5 8 6.5 2Z" fill={c} />
    </>
  ),
  flower: ({ c = "#f08bb4" }) => (
    <>
      <g fill={c}>{[0, 72, 144, 216, 288].map((r) => <ellipse key={r} cx="12" cy="6.2" rx="3.9" ry="4.9" transform={`rotate(${r} 12 12)`} />)}</g>
      <circle cx="12" cy="12" r="3.2" fill={GOLD} />
    </>
  ),
  daisy: ({ c = "#f08bb4" }) => (
    <>
      <path d="M12 9 V24" stroke="#3b9b5f" strokeWidth="1.7" />
      <path d="M12 21 C8 21 6.5 19 6 16.5 C9.5 16.5 11.5 18 12 21Z" fill="#5cb87c" />
      <g fill={c}>{[0, 60, 120, 180, 240, 300].map((r) => <ellipse key={r} cx="12" cy="4" rx="2.3" ry="3.5" transform={`rotate(${r} 12 8)`} />)}</g>
      <circle cx="12" cy="8" r="2.3" fill={GOLD} />
    </>
  ),
  pumpkin: () => (
    <>
      <path d="M12 7 C12 4 13 3 15 2.5" fill="none" stroke="#3b7a3f" strokeWidth="2.4" strokeLinecap="round" />
      <ellipse cx="7" cy="15" rx="5.5" ry="8" fill="#e9741c" /><ellipse cx="17" cy="15" rx="5.5" ry="8" fill="#e9741c" />
      <ellipse cx="12" cy="15" rx="6" ry="9" fill="#f58a2c" />
      <path d="M6 13.5 L8 10 L10 13.5Z M14 13.5 L16 10 L18 13.5Z M5.5 16 L8 17.3 L10 16.3 L12 17.5 L14 16.3 L16 17.3 L18.5 16 C17.5 20 15 21.3 12 21.3 C9 21.3 6.5 20 5.5 16Z" fill="#40210b" />
    </>
  ),
  ghost: () => (
    <>
      <path d="M4 24 V11 C4 5 7.5 1.5 12 1.5 C16.5 1.5 20 5 20 11 V24 L17.3 21.5 L14.7 24 L12 21.5 L9.3 24 L6.7 21.5Z" fill="#fff" stroke="#a9a3cf" strokeWidth=".9" strokeLinejoin="round" />
      <ellipse cx="9" cy="10.5" rx="1.4" ry="2" fill={INK} /><ellipse cx="15" cy="10.5" rx="1.4" ry="2" fill={INK} />
      <ellipse cx="12" cy="15.5" rx="1.6" ry="2" fill={INK} />
    </>
  ),
  bat: ({ c = "#4b3a78" }) => (
    <>
      <path d="M12 9 L10.4 6.3 L9.8 9.5 C7 6 3.5 6 0.5 7.5 C2.5 9 3 11.5 3 14 C5 12.5 7 13 8 15.5 C9.5 14.5 11 15.5 12 18 C13 15.5 14.5 14.5 16 15.5 C17 13 19 12.5 21 14 C21 11.5 21.5 9 23.5 7.5 C20.5 6 17 6 14.2 9.5 L13.6 6.3Z" fill={c} />
      <circle cx="11" cy="10.8" r=".6" fill={GOLD} /><circle cx="13" cy="10.8" r=".6" fill={GOLD} />
    </>
  ),
  spider: () => (
    <>
      <path d="M12 0 V9" stroke="#8d86a8" strokeWidth=".9" />
      <path d="M8 12 L3.5 9 L2.5 12 M8 14 L2.5 14.5 L2 18 M8.5 16 L5 18.5 L5.5 22 M16 12 L20.5 9 L21.5 12 M16 14 L21.5 14.5 L22 18 M15.5 16 L19 18.5 L18.5 22" fill="none" stroke={INK} strokeWidth="1.2" strokeLinejoin="round" />
      <circle cx="12" cy="14" r="5" fill={INK} />
      <circle cx="10.3" cy="13.4" r="1.1" fill="#fff" /><circle cx="13.7" cy="13.4" r="1.1" fill="#fff" />
    </>
  ),
  tomb: () => (
    <>
      <path d="M4 24 V10 A8 8 0 0 1 20 10 V24Z" fill="#aeb6c6" />
      <path d="M12 7 V16 M8.5 10.3 H15.5" stroke="#6b7488" strokeWidth="2" strokeLinecap="round" />
      <path d="M2 24 L4 20 L6 24 L8 21 L10 24Z" fill="#4d8b57" />
    </>
  ),
  witchhat: () => (
    <>
      <path d="M5 20 C7 15 9 8 11 4 C12.5 1.5 16 1.5 18.5 4 C16 4 15.5 5.5 16 8 C16.5 12 17.5 16 19 20Z" fill="#4b3a78" />
      <path d="M6.6 16 L5.3 19.5 H18.8 L17.7 16Z" fill="#f58a2c" />
      <ellipse cx="12" cy="20.5" rx="11.5" ry="2.8" fill="#4b3a78" />
    </>
  ),
  pennant: ({ c = K_RED }) => <path d="M2 0 H22 L12 22Z" fill={c} stroke="#fff" strokeWidth="1.2" strokeLinejoin="round" />,
  // The Kenyan flag: black, red, green with white edges, and the shield.
  kflag: () => (
    <>
      <path d="M1 4 H23 V9 H1Z" fill={INK} />
      <path d="M1 9 H23 V15 H1Z" fill={K_RED} />
      <path d="M1 15 H23 V20 H1Z" fill={K_GREEN} />
      <path d="M1 9 H23 M1 15 H23" stroke="#fff" strokeWidth="1" />
      <path d="M9 7 L15 17 M15 7 L9 17" stroke="#fff" strokeWidth=".9" />
      <ellipse cx="12" cy="12" rx="2.3" ry="4.4" fill={K_RED} stroke="#fff" strokeWidth=".6" />
      <path d="M10.2 9.5 Q11.2 12 10.2 14.5 M13.8 9.5 Q12.8 12 13.8 14.5" fill="none" stroke={INK} strokeWidth="1" />
      <circle cx="12" cy="12" r=".7" fill="#fff" />
    </>
  ),
  // The same flag on a pole, standing.
  kpole: () => (
    <>
      <path d="M3 1 V24" stroke="#8a6a3c" strokeWidth="1.7" strokeLinecap="round" />
      <path d="M4 2 H23 V6.3 H4Z" fill={INK} /><path d="M4 6.3 H23 V11 H4Z" fill={K_RED} /><path d="M4 11 H23 V15.3 H4Z" fill={K_GREEN} />
      <path d="M4 6.3 H23 M4 11 H23" stroke="#fff" strokeWidth=".9" />
      <path d="M11 4.5 L16 12.8 M16 4.5 L11 12.8" stroke="#fff" strokeWidth=".8" />
      <ellipse cx="13.5" cy="8.65" rx="1.9" ry="3.6" fill={K_RED} stroke="#fff" strokeWidth=".6" />
      <circle cx="13.5" cy="8.65" r=".7" fill="#fff" />
    </>
  ),
  shield: () => (
    <>
      <path d="M5 1.5 L19 23 M19 1.5 L5 23" stroke="#8a6a3c" strokeWidth="1.3" />
      <path d="M5 1 L7.5 3.2 L6 4.8Z M19 1 L16.5 3.2 L18 4.8Z" fill="#aeb6c6" />
      <path d="M12 2 C17 6 17 18 12 22.5 C7 18 7 6 12 2Z" fill={K_RED} stroke="#fff" strokeWidth=".8" />
      <path d="M8.6 7.5 C11 10 11 14.5 8.6 17 C8 14 8 10.5 8.6 7.5Z M15.4 7.5 C13 10 13 14.5 15.4 17 C16 14 16 10.5 15.4 7.5Z" fill={INK} />
      <ellipse cx="12" cy="12.2" rx="1.1" ry="2.2" fill="#fff" />
    </>
  ),
  acacia: () => (
    <>
      <path d="M11 24 C11.5 18 11 15 6.5 10 M12.5 24 C12.5 18 13 14 18 9.5 M12 17 V9" fill="none" stroke="#7a5230" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M1 10 C1 7 5 7.5 6 5.8 C8 3 15 2.8 17 5 C19 5 23 6.5 23 9.5 C19 10.8 5 11.2 1 10Z" fill="#3f8f4f" />
    </>
  ),
  giraffe: () => (
    <>
      <path d="M8 17 V24 M10.5 17 V24 M16 17 V24 M18.5 17 V24" stroke="#d99a3a" strokeWidth="1.5" />
      <path d="M19.5 13 C21.5 15 21 17.5 20.5 19" fill="none" stroke="#9a5f1e" strokeWidth="1" />
      <path d="M7 18 L6.3 5 L3 5.5 C1.8 5.5 1.8 3.5 3 3 L6.5 1.8 C8 1.5 9 2.5 9.2 4 L11 12 H18 C20 12 20.3 14 19.8 18Z" fill="#edb04c" />
      <path d="M7 0 V2" stroke="#9a5f1e" strokeWidth="1" />
      <g fill="#9a5f1e"><circle cx="7.9" cy="6" r=".8" /><circle cx="8.4" cy="9.2" r=".9" /><circle cx="9" cy="13" r="1.1" /><circle cx="12.5" cy="14.5" r="1.3" /><circle cx="16.5" cy="14.3" r="1.2" /><circle cx="14.6" cy="16.6" r=".8" /><circle cx="9.5" cy="16.3" r=".8" /></g>
      <circle cx="5.3" cy="3.5" r=".6" fill={INK} />
    </>
  ),
  medal: () => (
    <>
      <path d="M6 0 H10.5 L13.5 11 H10Z" fill={INK} /><path d="M18 0 H13.5 L10.5 11 H14Z" fill={K_GREEN} />
      <circle cx="12" cy="16.5" r="7" fill={GOLD} stroke="#d9a520" strokeWidth="1" />
      <path d="M12 12 L13.3 15 L16.5 15.3 L14.1 17.4 L14.8 20.5 L12 18.9 L9.2 20.5 L9.9 17.4 L7.5 15.3 L10.7 15Z" fill="#fff" />
    </>
  ),
  hardhat: ({ c = "#f4c430" }) => (
    <>
      <path d="M3.5 20 C3.5 12 7 8 12 8 C17 8 20.5 12 20.5 20Z" fill={c} />
      <path d="M10 7 H14 V16 H10Z" fill="#d9a520" />
      <rect x="1" y="19.5" width="22" height="4.5" rx="2" fill="#d9a520" />
    </>
  ),
  gear: ({ c = "#8fa1b8" }) => (
    <>
      <g fill={c}>{[0, 45, 90, 135].map((r) => <rect key={r} x="9.8" y="1" width="4.4" height="22" rx="1" transform={`rotate(${r} 12 12)`} />)}<circle cx="12" cy="12" r="8" /></g>
      <circle cx="12" cy="12" r="3.4" fill="#fff" />
    </>
  ),
  wrench: ({ c = "#5d9fd6" }) => <path d="M17.5 1.5 A6 6 0 0 0 10.8 9.5 L2.6 17.7 A2.6 2.6 0 0 0 6.3 21.4 L14.5 13.2 A6 6 0 0 0 22.5 6.5 L18.8 9.4 L15.4 8.6 L14.6 5.2Z" fill={c} />,
  cone: () => (
    <>
      <path d="M10 2 H14 L19 21 H5Z" fill="#f58a2c" />
      <path d="M8.6 8 H15.4 L16.6 12.5 H7.4Z" fill="#fff" />
      <rect x="2" y="20.5" width="20" height="3.5" rx="1" fill="#d96a12" />
    </>
  ),
  venus: ({ c = "#8f5bd6" }) => (
    <g fill="none" stroke={c} strokeWidth="2.8" strokeLinecap="round"><circle cx="12" cy="8" r="5.7" /><path d="M12 14 V22.3 M8 18.3 H16" /></g>
  ),
  globe: () => (
    <>
      <circle cx="12" cy="12" r="10" fill="#6db9ee" />
      <path d="M5 5 C8 3 11 3 12 4.5 C12.5 6.5 9.5 7 9.5 9 C9 11 6 10 5.5 12 C4.5 13 2.5 12 2.2 10.5 C2.5 8 3.5 6.3 5 5Z M13 11 C15.5 9 19 9.5 21.8 10.5 C22.3 14 20.5 18 17.5 20 C15.5 19.5 16 17 14.5 15.5 C13 14.5 12 12.5 13 11Z M7 15.5 C9.5 15.5 10.5 17.5 9.5 21 C7 20.3 5.3 18.7 4.5 17Z" fill="#4faf62" />
    </>
  ),
  leaf: ({ c = "#4faf62" }) => (
    <>
      <path d="M3 21 C2 10 9 3 21 3 C21.5 15 14 21.5 5.5 19.5Z" fill={c} />
      <path d="M3 21.5 L15 9 M9 15 V10 M9 15.2 H14" fill="none" stroke="#fff" strokeOpacity=".75" strokeWidth="1.2" strokeLinecap="round" />
    </>
  ),
  tree: () => (
    <>
      <path d="M12 24 V11 M12 18 L8 14 M12 16 L16 12" stroke="#7a5230" strokeWidth="2" strokeLinecap="round" />
      <g fill="#4faf62"><circle cx="7.5" cy="10" r="5" /><circle cx="16.5" cy="9.5" r="5" /><circle cx="12" cy="6.3" r="5.5" /></g>
      <path d="M12 23 V11" stroke="#7a5230" strokeWidth="1.8" strokeLinecap="round" />
    </>
  ),
  sapling: () => (
    <>
      <path d="M4 24 C5 19.5 19 19.5 20 24Z" fill="#8a5a34" />
      <path d="M12 21 V9" stroke="#3b9b5f" strokeWidth="1.8" />
      <path d="M12 13 C5.5 13 3.5 9 3.5 5.5 C9 5.5 12 8 12 13Z M12 11 C12 5.5 15 2.5 20.5 2.5 C20.5 7.5 18 11 12 11Z" fill="#5cb87c" />
    </>
  ),
  africa: ({ c = "#2f9b57" }) => <path d="M7.2 2.2 L12.2 1.4 L13 3 L17.6 3.4 L19 7.6 L20.4 9.8 L23 9.6 C22.6 12 19.8 13.6 19.2 15.6 L19.4 18 L17.2 19.6 L16.6 21.4 C15.6 23 13.6 23.2 12.8 22.6 C12 20 11.2 18.6 11.4 16.6 C11.6 15 10.4 13.8 10.4 12 L8.2 11.2 L4.6 11.6 L2 8.8 L2.4 6 L4.8 3.6Z M21.8 15.2 L22.4 17 L21.2 20 L20.2 19.4 L20.4 17Z" fill={c} stroke={c} strokeWidth=".6" strokeLinejoin="round" />,
  drum: () => (
    <>
      <path d="M4 4 L8 15 L6.5 24 H17.5 L16 15 L20 4Z" fill="#b5602a" />
      <path d="M4.5 6 L8 14 L9.3 6 L12 14.5 L14.7 6 L16 14 L19.5 6" fill="none" stroke="#ffe0a3" strokeWidth="1" strokeLinejoin="round" />
      <path d="M7.7 15 H16.3" stroke={K_RED} strokeWidth="2" />
      <ellipse cx="12" cy="4" rx="8.2" ry="2.8" fill="#ffe9c2" stroke="#7a3f18" strokeWidth=".9" />
    </>
  ),
  tie: ({ c = "#4a7fd0" }) => (
    <>
      <path d="M8.5 1 H15.5 L14 6 H10Z" fill={c} />
      <path d="M10 6.5 H14 L17 18 L12 23.5 L7 18Z" fill={c} />
      <path d="M9.3 9.5 L14.2 8 M8.4 13.5 L15.3 11.3 M7.5 17.3 L16.3 14.7" stroke="#fff" strokeOpacity=".7" strokeWidth="1.3" />
    </>
  ),
  moustache: ({ c = "#5b4030" }) => <path d="M12 9.5 C9.5 6.5 5.5 8 4.5 11 C4 12.5 2.5 13 0.8 12 C1.5 16.5 9.5 18 12 13.2 C14.5 18 22.5 16.5 23.2 12 C21.5 13 20 12.5 19.5 11 C18.5 8 14.5 6.5 12 9.5Z" fill={c} />,
  mug: () => (
    <>
      <path d="M17 11.5 H19.5 A3 3 0 0 1 19.5 19 H17" fill="none" stroke="#3d9fc4" strokeWidth="2" />
      <path d="M3 8.5 H18 V21 A3 3 0 0 1 15 24 H6 A3 3 0 0 1 3 21Z" fill="#6cc4e4" />
      <path d="M10.5 20 C7 17.3 6.5 16 6.5 14.7 A2.1 2.1 0 0 1 10.5 14 A2.1 2.1 0 0 1 14.5 14.7 C14.5 16 14 17.3 10.5 20Z" fill="#fff" />
      <path d="M7.5 6 C6.5 4.5 8.5 3.5 7.5 1.5 M13 6 C12 4.5 14 3.5 13 1.5" fill="none" stroke="#a9b6c6" strokeWidth="1.2" strokeLinecap="round" />
    </>
  ),
  bouquet: () => (
    <>
      <path d="M6 11 L12 20 L18 11" fill="#5cb87c" />
      <g fill="#f08bb4"><circle cx="6.5" cy="8" r="3.7" /><circle cx="17.5" cy="8" r="3.7" /></g>
      <circle cx="12" cy="5" r="4" fill="#a79bf0" /><circle cx="12" cy="10.5" r="3.5" fill="#f5a06b" />
      <g fill="#fff3c4"><circle cx="6.5" cy="8" r="1.2" /><circle cx="17.5" cy="8" r="1.2" /><circle cx="12" cy="5" r="1.3" /><circle cx="12" cy="10.5" r="1.1" /></g>
      <path d="M6 13 L12 15.5 L18 13 L14.5 24 H9.5Z" fill="#ffe3ec" stroke="#e58aaa" strokeWidth=".8" strokeLinejoin="round" />
      <path d="M8.3 19 H15.7" stroke="#d92f5b" strokeWidth="1.6" />
    </>
  ),
  palette: () => (
    <>
      <path d="M12 3 C18 3 23 7 23 12 C23 15 20.5 16 18 15.5 C15.5 15 14 16.5 15 18.5 C16 20.5 14.5 22 12 22 C6 22 1 18 1 12.5 C1 7 6 3 12 3Z" fill="#dcae74" />
      <circle cx="6" cy="12" r="1.9" fill="#ef5b5b" /><circle cx="9" cy="7.5" r="1.9" fill={GOLD} /><circle cx="14.5" cy="6.8" r="1.9" fill="#14b8a6" /><circle cx="18.7" cy="10.5" r="1.9" fill="#6f66e0" />
    </>
  ),
  brush: ({ c = "#ef5b5b" }) => (
    <>
      <path d="M10.5 24 L10 12 H14 L13.5 24Z" fill="#dcae74" />
      <rect x="9" y="8.5" width="6" height="4" fill="#aeb6c6" />
      <path d="M9 8.5 C8 5 11 4 12 0.5 C13 4 16 5 15 8.5Z" fill={c} />
    </>
  ),
  cube: ({ c = ["#9eeedb", "#4fc9b8", "#0f8f82"] }) => (
    <><path d="M12 1.5 L21.5 7 L12 12.5 L2.5 7Z" fill={c[0]} /><path d="M2.5 7 L12 12.5 V23.5 L2.5 18Z" fill={c[1]} /><path d="M21.5 7 L12 12.5 V23.5 L21.5 18Z" fill={c[2]} /></>
  ),
  diya: () => (
    <>
      <path d="M12 2 C15.5 6.5 16 9 15 11.5 C14 14 10 14 9 11.5 C8 9 8.5 6.5 12 2Z" fill="#f58a2c" />
      <path d="M12 6.5 C13.7 9 13.8 10.5 13 12 H11 C10.2 10.5 10.3 9 12 6.5Z" fill="#ffe98a" />
      <path d="M1 13 C5 15 19 15 23 13 C22 20 18 24 12 24 C6 24 2 20 1 13Z" fill="#b8452f" />
      <g fill={GOLD}><circle cx="7" cy="18.3" r="1.1" /><circle cx="12" cy="19.3" r="1.1" /><circle cx="17" cy="18.3" r="1.1" /></g>
    </>
  ),
  rangoli: () => (
    <>
      {[0, 45, 90, 135, 180, 225, 270, 315].map((r, i) => <path key={r} d="M12 12 C8.5 8 9.5 4 12 1 C14.5 4 15.5 8 12 12Z" fill={i % 2 ? GOLD : "#d94f93"} transform={`rotate(${r} 12 12)`} />)}
      <circle cx="12" cy="12" r="2.6" fill="#6f4bc4" />
    </>
  ),
  sparkle: ({ c = GOLD }) => <path d="M12 1 C12.8 8.5 15.5 11.2 23 12 C15.5 12.8 12.8 15.5 12 23 C11.2 15.5 8.5 12.8 1 12 C8.5 11.2 11.2 8.5 12 1Z" fill={c} />,
};

// Also works nested inside another <svg>, placed with x and y.
export function Motif({ m, size, x, y }) {
  const [name, props] = Array.isArray(m) ? m : [m, {}];
  const Draw = M[name];
  return (
    <svg x={x} y={y} width={size} height={size} viewBox="0 0 24 24" className="block overflow-visible">
      <Draw {...props} />
    </svg>
  );
}
