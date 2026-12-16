// Chess-style iconic piece set for Chu Shogi (Viewer B).
// Provides 28 cohesive, chess-inspired vector silhouettes covering all 21 base
// piece types and 7 unique promoted-only pieces, without any kanji.
//
// Visual encoding (3 things at a glance):
//   1. Owner: Light Ivory (Sente) vs Deep Ebony (Gote)
//   2. Current movement: Destination movement archetype silhouette
//   3. Promotion status: Combined crimson color shift + corner promotion seal
(() => {
  "use strict";

  const SVG_NS = "http://www.w3.org/2000/svg";

  function svgEl(tag, attrs) {
    const n = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
    }
    return n;
  }

  // Resolve a piece { code, promoted } to its current movement archetype key.
  function movementKey(p) {
    if (!p.promoted) return p.code;
    switch (p.code) {
      case "p": return "g";  // tokin -> gold
      case "i": return "e";  // promoted go-between -> drunk elephant
      case "c": return "m";  // promoted copper -> side mover
      case "s": return "v";  // promoted silver -> vertical mover
      case "f": return "b";  // promoted leopard -> bishop
      case "g": return "r";  // promoted gold -> rook
      case "b": return "h";  // promoted bishop -> dragon horse
      case "r": return "d";  // promoted rook -> dragon king
      case "o": return "n";  // promoted kirin -> lion
      case "x": return "q";  // promoted phoenix -> queen
      case "e": return "+e"; // crown prince (distinct royal coronet)
      default:  return "+" + p.code; // +l, +a, +m, +v, +t, +h, +d
    }
  }

  // Subtle piece-size hierarchy matching chess/shogi proportions
  const SCALE_LARGE = new Set(["k", "+e", "q", "n", "+h", "+d"]);
  const SCALE_SMALL = new Set(["p", "i"]);
  function iconScale(key) {
    if (SCALE_LARGE.has(key)) return 1.0;
    if (SCALE_SMALL.has(key)) return 0.86;
    return 0.94;
  }

  // Shared SVG gradients for the chess-style pieces (installed once in #board).
  function createChessDefsSvg() {
    const svg = svgEl("svg", {
      class: "vb-chess-defs",
      width: 0,
      height: 0,
      "aria-hidden": "true",
      style: "position:absolute;width:0;height:0;overflow:hidden;pointer-events:none",
    });
    const defs = svg.appendChild(svgEl("defs"));

    const addGrad = (id, stops) => {
      const g = defs.appendChild(svgEl("linearGradient", { id, x1: "18%", y1: "8%", x2: "84%", y2: "94%" }));
      for (const [off, col] of stops) g.appendChild(svgEl("stop", { offset: off, "stop-color": col }));
    };

    // 1. Sente (Light Ivory) — unpromoted
    addGrad("ch-fill-b", [["0%", "#fffdf7"], ["50%", "#f5ead2"], ["100%", "#dfd0ae"]]);
    // 2. Sente (Ivory-Rose) — promoted
    addGrad("ch-fill-bp", [["0%", "#fff7f4"], ["50%", "#fbe2da"], ["100%", "#ebbdb1"]]);
    // 3. Gote (Deep Ebony) — unpromoted
    addGrad("ch-fill-w", [["0%", "#4c433b"], ["45%", "#2b241e"], ["100%", "#16120f"]]);
    // 4. Gote (Deep Crimson-Mahogany) — promoted
    addGrad("ch-fill-wp", [["0%", "#982722"], ["48%", "#6c1512"], ["100%", "#420908"]]);
    // 5. Promotion seal medallion
    addGrad("ch-badge-gold", [["0%", "#ffe58a"], ["100%", "#d9941e"]]);

    return svg;
  }

  // Each icon draws inside viewBox="0 0 100 100" using:
  //   P = primary fill + outer stroke (main silhouette)
  //   D = internal detail line (stroke = detailColor, no fill)
  //   A = solid accent dot/cutout (fill = detailColor, no stroke)
  // Consistent 3.6px outer stroke and 2.8px inner detail lines keep every
  // silhouette bold, crisp, and legible even at 28px on a phone screen.
  const ICONS = {
    // ---- Family 1: Exact Chess Counterparts ------------------------------
    // King: Traditional wide imperial Staunton King with bold cross finial
    k(g, s) {
      // Compact, sturdy cross finial
      g.appendChild(s.P("path", { d: "M46,8 H54 V15 H62 V22 H54 V28 H46 V22 H38 V15 H46 Z" }));
      // Broad, regal crown lobes sweeping out to x=16..84
      g.appendChild(s.P("path", { d: "M50,33 C42,24 16,25 16,42 C16,55 25,62 29,69 H71 C75,62 84,55 84,42 C84,25 58,24 50,33 Z" }));
      // Broad stately pedestal base
      g.appendChild(s.P("path", { d: "M22,76 C22,70 31,69 50,69 C69,69 78,70 78,76 L82,86 C82,90 74,92 50,92 C26,92 18,90 18,86 Z" }));
      // Crisp crown ribs & base collar bands
      g.appendChild(s.D("path", { d: "M50,33 V67 M29,60 Q50,55 71,60 M28,77 H72 M24,85 H76" }));
    },

    // Crown Prince (+e): Distinct royal coronet (3 regal peaks + orb finial)
    "+e"(g, s) {
      g.appendChild(s.P("circle", { cx: 50, cy: 16, r: 5.5 }));
      g.appendChild(s.P("path", { d: "M22,34 L34,50 L50,24 L66,50 L78,34 L71,69 H29 Z" }));
      g.appendChild(s.P("path", { d: "M25,76 C25,70 33,69 50,69 C67,69 75,70 75,76 L79,87 C79,91 72,92 50,92 C28,92 21,91 21,87 Z" }));
      g.appendChild(s.D("path", { d: "M34,60 H66 M30,78 H70 M27,85 H73" }));
      g.appendChild(s.A("circle", { cx: 50, cy: 48, r: 3.8 }));
    },

    // Queen (Free King): Classic 5-point Staunton Queen coronet with orbs
    q(g, s) {
      for (const [cx, cy] of [[18, 28], [34, 20], [50, 16], [66, 20], [82, 28]]) {
        g.appendChild(s.P("circle", { cx, cy, r: 4.8 }));
      }
      g.appendChild(s.P("path", { d: "M20,33 L33,56 L36,26 L46,54 L50,22 L54,54 L64,26 L67,56 L80,33 L72,71 H28 Z" }));
      g.appendChild(s.P("path", { d: "M24,78 C24,72 34,71 50,71 C66,71 76,72 76,78 L79,87 C79,91 72,92 50,92 C28,92 21,91 21,87 Z" }));
      g.appendChild(s.D("path", { d: "M31,64 H69 M29,79 H71 M27,86 H73" }));
    },

    // Rook: Classic crenellated Staunton castle tower
    r(g, s) {
      g.appendChild(s.P("path", { d: "M24,18 H35 V28 H44 V18 H56 V28 H65 V18 H76 V36 L68,43 V69 L76,77 V89 H24 V77 L32,69 V43 L24,36 Z" }));
      g.appendChild(s.D("path", { d: "M30,38 H70 M34,45 H66 M33,69 H67 M28,81 H72" }));
    },

    // Bishop: Classic tall pointed Staunton mitre with diagonal slash
    b(g, s) {
      g.appendChild(s.P("circle", { cx: 50, cy: 15, r: 5.5 }));
      g.appendChild(s.P("path", { d: "M50,22 C35,31 28,46 31,61 L35,69 H65 L69,61 C72,46 65,31 50,22 Z" }));
      g.appendChild(s.P("path", { d: "M24,77 C24,71 34,69 50,69 C66,69 76,71 76,77 L79,88 H21 Z" }));
      g.appendChild(s.D("path", { d: "M42,46 L61,34 M38,61 H62 M30,80 H70" }));
    },

    // Pawn: Classic compact Staunton Pawn
    p(g, s) {
      g.appendChild(s.P("circle", { cx: 50, cy: 29, r: 14 }));
      g.appendChild(s.P("path", { d: "M36,46 C36,42 42,41 50,41 C58,41 64,42 64,46 C64,50 60,51 58,53 C61,62 66,70 72,76 L75,88 H25 L28,76 C34,70 39,62 42,53 C40,51 36,50 36,46 Z" }));
      g.appendChild(s.D("path", { d: "M32,80 H68" }));
    },

    // ---- Family 2: Linear Movers & Step Pieces ---------------------------
    // Go-Between (steps 1 up/down): Compact double-headed vertical spindle
    i(g, s) {
      g.appendChild(s.P("path", { d: "M50,11 L68,31 H57 V69 H68 L50,89 L32,69 H43 V31 H32 Z" }));
      g.appendChild(s.A("circle", { cx: 50, cy: 50, r: 6 }));
    },

    // Lance (slides straight forward): Tall sleek spearhead on pedestal
    l(g, s) {
      g.appendChild(s.P("path", { d: "M50,9 L67,44 L57,41 V71 L71,78 V89 H29 V78 L43,71 V41 L33,44 Z" }));
      g.appendChild(s.D("path", { d: "M50,21 V68 M36,81 H64" }));
    },

    // Reverse Chariot (slides up & down): Vertical double-pointed chariot axle + wheel
    a(g, s) {
      g.appendChild(s.P("path", { d: "M50,9 L64,26 H55 V74 H64 L50,91 L36,74 H45 V26 H36 Z" }));
      g.appendChild(s.P("circle", { cx: 50, cy: 50, r: 18 }));
      g.appendChild(s.D("path", { d: "M50,36 V64 M36,50 H64 M40,40 L60,60 M60,40 L40,60" }));
      g.appendChild(s.A("circle", { cx: 50, cy: 50, r: 4.5 }));
    },

    // Side Mover (slides left/right, steps up/down): Wide horizontal double-wing slider
    m(g, s) {
      g.appendChild(s.P("path", { d: "M9,50 L29,32 V42 H42 V28 H58 V42 H71 V32 L91,50 L71,68 V58 H58 V72 H42 V58 H29 V68 Z" }));
      g.appendChild(s.D("path", { d: "M24,50 H76" }));
      g.appendChild(s.A("circle", { cx: 50, cy: 50, r: 4.8 }));
    },

    // Vertical Mover (slides up/down, steps left/right): Tall vertical double-spire with side guards
    v(g, s) {
      g.appendChild(s.P("path", { d: "M50,9 L68,29 H58 V42 H72 V58 H58 V71 H68 L50,91 L32,71 H42 V58 H28 V42 H42 V29 H32 Z" }));
      g.appendChild(s.D("path", { d: "M50,24 V76" }));
      g.appendChild(s.A("circle", { cx: 50, cy: 50, r: 4.8 }));
    },

    // ---- Family 3: Three Metal Generals & Three Close-Combat Beasts ------
    // Gold General (6 steps: orth + fwd-diag): Broad noble flat-top heater shield with crown chevron
    g(g, s) {
      g.appendChild(s.P("path", { d: "M20,18 H80 V51 C80,72 65,84 50,91 C35,84 20,72 20,51 Z" }));
      g.appendChild(s.D("path", { d: "M29,31 H71 M31,48 L50,35 L69,48 M50,35 V76" }));
      g.appendChild(s.A("circle", { cx: 50, cy: 24.5, r: 3.2 }));
    },

    // Silver General (3 fwd + 2 back-diag): Pointed kite shield with crisp X-saltire
    s(g, s) {
      g.appendChild(s.P("path", { d: "M50,12 L79,30 L72,66 L50,90 L28,66 L21,30 Z" }));
      g.appendChild(s.D("path", { d: "M35,34 L65,64 M65,34 L35,64 M50,23 V44" }));
      g.appendChild(s.A("circle", { cx: 50, cy: 49, r: 4.2 }));
    },

    // Copper General (3 fwd + 1 back): Sturdy 3-prong forward trident crest on base
    c(g, s) {
      g.appendChild(s.P("path", { d: "M23,22 L31,15 L37,24 V44 H45 V19 L50,11 L55,19 V44 H63 V24 L69,15 L77,22 V50 C77,58 67,63 57,65 V75 L71,82 V90 H29 V82 L43,75 V65 C33,63 23,58 23,50 Z" }));
      g.appendChild(s.D("path", { d: "M35,54 H65 M36,83 H64" }));
    },

    // Ferocious Leopard (4 diags + up/down): Sleek crouching/prowling feline silhouette
    f(g, s) {
      g.appendChild(s.P("path", { d: "M16,84 C14,72 20,62 29,57 C20,52 13,43 16,32 C18,24 25,21 31,26 C26,32 27,40 34,46 C42,41 52,39 61,40 L66,29 L73,35 C79,36 85,40 86,47 C86,54 80,58 73,58 L69,63 L79,76 C82,80 80,85 74,85 H63 L57,72 H42 L37,85 H22 C18,85 16,85 16,84 Z" }));
      g.appendChild(s.A("circle", { cx: 74, cy: 45, r: 2.9 }));
      g.appendChild(s.A("circle", { cx: 48, cy: 52, r: 3.1 }));
      g.appendChild(s.A("circle", { cx: 36, cy: 61, r: 3.1 }));
      g.appendChild(s.A("circle", { cx: 56, cy: 60, r: 2.8 }));
    },

    // Blind Tiger (all 8 except straight forward): Bold front-facing striped tiger head
    t(g, s) {
      g.appendChild(s.P("path", { d: "M21,25 L35,20 L42,28 H58 L65,20 L79,25 L75,41 C82,47 84,58 78,68 L67,79 C61,86 55,89 50,89 C45,89 39,86 33,79 L22,68 C16,58 18,47 25,41 Z" }));
      // Bold tiger forehead stripes, fierce eyes & muzzle
      g.appendChild(s.D("path", { d: "M44,32 L50,40 L56,32 M27,51 H36 M64,51 H73 M39,67 L50,61 L61,67 M50,61 V75 M41,76 Q50,81 59,76" }));
      g.appendChild(s.A("circle", { cx: 38, cy: 48, r: 3.4 }));
      g.appendChild(s.A("circle", { cx: 62, cy: 48, r: 3.4 }));
    },

    // Drunk Elephant (all 8 except straight back): Iconic wide-eared elephant head with curved trunk
    e(g, s) {
      g.appendChild(s.P("path", { d: "M31,26 C18,22 10,33 11,48 C12,62 22,69 32,64 C35,69 40,72 44,73 C44,83 49,91 59,90 C66,89 69,82 64,78 C60,76 57,80 55,79 C53,78 54,73 56,72 C61,71 65,68 68,64 C78,69 88,62 89,48 C90,33 82,22 69,26 C64,18 57,15 50,15 C43,15 36,18 31,26 Z" }));
      // Ears crease, tusks, eyes
      g.appendChild(s.D("path", { d: "M31,29 C28,41 29,52 33,61 M69,29 C72,41 71,52 67,61 M37,59 Q34,71 29,73 M63,59 Q66,71 71,73" }));
      g.appendChild(s.A("circle", { cx: 41, cy: 43, r: 3.2 }));
      g.appendChild(s.A("circle", { cx: 59, cy: 43, r: 3.2 }));
    },

    // ---- Family 4: Major Mythical & Compound Pieces ----------------------
    // Dragon Horse (Bishop + King): Classic Staunton Knight with sleek bishop crown crest
    h(g, s) {
      g.appendChild(s.P("path", { d: "M24,89 L26,77 C27,63 34,53 41,47 C36,48 27,51 23,49 C19,47 21,39 27,33 L39,23 L38,11 L50,18 C63,17 75,27 78,43 C81,56 76,68 72,77 L76,89 Z" }));
      g.appendChild(s.D("path", { d: "M53,27 C64,32 69,44 68,58 M41,47 C47,42 52,39 56,39 M28,81 H72" }));
      g.appendChild(s.A("circle", { cx: 41, cy: 33, r: 3.3 }));
    },

    // Dragon King (Rook + King): Bold heraldic Dragon head with swept horns on castle base
    d(g, s) {
      g.appendChild(s.P("path", { d: "M23,89 V77 L31,70 C29,57 34,47 43,41 L24,33 C20,29 22,23 28,23 L46,27 L41,11 L56,22 L73,13 L65,29 C76,34 83,42 84,50 C77,53 69,53 61,50 L74,62 C70,67 66,69 65,70 L77,77 V89 Z" }));
      g.appendChild(s.D("path", { d: "M29,80 H71 M35,70 H65 M49,38 L71,44 M38,54 C46,56 53,58 58,62" }));
      g.appendChild(s.A("circle", { cx: 56, cy: 33, r: 3.4 }));
    },

    // Lion (2-step / 2-jump powerhouse): Majestic sunburst-maned Lion face
    n(g, s) {
      // Radiant 10-point lion mane
      g.appendChild(s.P("path", { d: "M50,9 L59,20 L74,15 L75,30 L89,35 L81,49 L89,63 L75,68 L73,83 L59,78 L50,90 L41,78 L27,83 L25,68 L11,63 L19,49 L11,35 L25,30 L26,15 L41,20 Z" }));
      // Inner lion face ring + fierce eyes + nose/muzzle
      g.appendChild(s.D("circle", { cx: 50, cy: 49, r: 22 }));
      g.appendChild(s.A("circle", { cx: 41, cy: 44, r: 3.5 }));
      g.appendChild(s.A("circle", { cx: 59, cy: 44, r: 3.5 }));
      g.appendChild(s.A("polygon", { points: "45,52 55,52 50,58" }));
      g.appendChild(s.D("path", { d: "M42,63 Q50,58 58,63" }));
    },

    // Kirin (1 diag + 2 orth jump): Regal Unicorn facing right with bold dramatic forward horn
    o(g, s) {
      g.appendChild(s.P("path", { d: "M24,89 L28,76 C23,65 21,51 26,38 C31,26 42,20 53,22 L87,9 L63,31 L77,42 C80,46 78,53 72,53 L59,51 C66,59 71,71 74,89 Z" }));
      g.appendChild(s.D("path", { d: "M34,39 C32,51 35,63 40,74 M60,29 L77,16 M28,81 H70" }));
      g.appendChild(s.A("circle", { cx: 58, cy: 38, r: 3.3 }));
    },

    // Phoenix (1 orth + 2 diag jump): Majestic rising Firebird with arched wings & crested head
    x(g, s) {
      g.appendChild(s.P("path", { d: "M50,11 L57,18 C59,23 57,28 54,32 C66,22 81,16 90,23 C87,39 76,52 60,56 C65,64 71,74 75,85 L58,76 L50,89 L42,76 L25,85 C29,74 35,64 40,56 C24,52 13,39 10,23 C19,16 34,22 46,32 C43,28 41,23 43,18 Z" }));
      g.appendChild(s.D("path", { d: "M50,28 V76 M20,31 Q33,42 44,48 M80,31 Q67,42 56,48" }));
      g.appendChild(s.A("circle", { cx: 50, cy: 22, r: 2.8 }));
    },

    // ---- Family 5: 7 Unique Promoted-Only Super-Pieces -------------------
    // White Horse (+l): Dynamic winged galloping warhorse facing right
    "+l"(g, s) {
      g.appendChild(s.P("path", { d: "M17,88 C21,70 28,59 35,51 L13,44 C20,33 31,27 44,27 L49,15 L58,24 L74,29 C81,32 82,40 76,44 L63,46 C69,55 75,69 79,88 Z" }));
      g.appendChild(s.D("path", { d: "M24,42 Q37,39 48,43 M24,80 H74 M52,33 L64,36" }));
      g.appendChild(s.A("circle", { cx: 61, cy: 34, r: 3.2 }));
    },

    // Whale (+a): Iconic breaching Whale tail fluke rising above wave
    "+a"(g, s) {
      g.appendChild(s.P("path", { d: "M50,43 C43,27 25,18 11,24 C17,39 28,48 41,51 C42,61 38,71 30,77 H70 C62,71 58,61 59,51 C72,48 83,39 89,24 C75,18 57,27 50,43 Z" }));
      g.appendChild(s.P("path", { d: "M17,84 Q33,75 50,84 Q67,93 83,84 L81,91 Q66,97 50,90 Q34,83 19,91 Z" }));
      g.appendChild(s.D("path", { d: "M50,44 V72 M22,31 Q35,38 45,45 M78,31 Q65,38 55,45" }));
    },

    // Free Boar (+m): Fierce charging Wild Boar with bold upturned tusks
    "+m"(g, s) {
      g.appendChild(s.P("path", { d: "M22,34 L34,25 L41,31 H59 L66,25 L78,34 L73,47 C79,53 81,61 77,69 L88,54 C91,64 85,77 71,79 C65,86 58,89 50,89 C42,89 35,86 29,79 C15,77 9,64 12,54 L23,69 C19,61 21,53 27,47 Z" }));
      // Snout oval & nostrils + fierce eyes
      g.appendChild(s.D("ellipse", { cx: 50, cy: 67, rx: 14, ry: 10 }));
      g.appendChild(s.A("circle", { cx: 45, cy: 67, r: 2.7 }));
      g.appendChild(s.A("circle", { cx: 55, cy: 67, r: 2.7 }));
      g.appendChild(s.A("circle", { cx: 36, cy: 48, r: 3.3 }));
      g.appendChild(s.A("circle", { cx: 64, cy: 48, r: 3.3 }));
    },

    // Flying Ox (+v): Bold Bull head with wide sweeping crescent horns
    "+v"(g, s) {
      g.appendChild(s.P("path", { d: "M12,18 C11,36 20,46 31,47 L28,58 C28,74 38,87 50,89 C62,87 72,74 72,58 L69,47 C80,46 89,36 88,18 C80,29 72,33 61,32 C54,30 46,30 39,32 C28,33 20,29 12,18 Z" }));
      g.appendChild(s.D("path", { d: "M38,74 Q50,82 62,74 M42,40 H58" }));
      g.appendChild(s.A("circle", { cx: 40, cy: 55, r: 3.3 }));
      g.appendChild(s.A("circle", { cx: 60, cy: 55, r: 3.3 }));
      g.appendChild(s.A("circle", { cx: 45, cy: 71, r: 2.3 }));
      g.appendChild(s.A("circle", { cx: 55, cy: 71, r: 2.3 }));
    },

    // Flying Stag (+t): Noble Stag head with tall branching antlers
    "+t"(g, s) {
      // Branching antlers
      g.appendChild(s.P("path", { d: "M41,44 L29,28 L17,31 L27,22 L24,11 L35,20 L43,13 L41,28 L46,41 H54 L59,28 L57,13 L65,20 L76,11 L73,22 L83,31 L71,28 L59,44 L73,48 L67,58 L62,75 L50,90 L38,75 L33,58 L27,48 Z" }));
      g.appendChild(s.A("circle", { cx: 43, cy: 59, r: 3.1 }));
      g.appendChild(s.A("circle", { cx: 57, cy: 59, r: 3.1 }));
      g.appendChild(s.A("polygon", { points: "46,75 54,75 50,81" }));
    },

    // Horned Falcon (+h): Diving sharp-winged Falcon with horned head tufts
    "+h"(g, s) {
      g.appendChild(s.P("path", { d: "M35,14 L46,24 H54 L65,14 L61,30 L89,40 L72,56 L62,52 L65,78 L50,89 L35,78 L38,52 L28,56 L11,40 L39,30 Z" }));
      g.appendChild(s.D("path", { d: "M42,35 L50,43 L58,35 M50,43 V76 M24,42 L42,48 M76,42 L58,48" }));
      g.appendChild(s.A("circle", { cx: 44, cy: 31, r: 2.6 }));
      g.appendChild(s.A("circle", { cx: 56, cy: 31, r: 2.6 }));
    },

    // Soaring Eagle (+d): Grand heraldic Eagle with broad outstretched wings
    "+d"(g, s) {
      g.appendChild(s.P("path", { d: "M50,14 C56,14 60,18 60,24 L67,26 L59,31 L63,36 C74,29 84,26 91,31 C88,41 82,48 73,53 L81,58 C73,63 64,63 58,60 L66,85 L50,79 L34,85 L42,60 C36,63 27,63 19,58 L27,53 C18,48 12,41 9,31 C16,26 26,29 37,36 L41,31 L40,24 C40,18 44,14 50,14 Z" }));
      g.appendChild(s.D("path", { d: "M50,34 V72 M19,38 L42,47 M81,38 L58,47 M41,58 H59" }));
      g.appendChild(s.A("circle", { cx: 51, cy: 23, r: 2.5 }));
    },
  };

  function createChessPieceNode(p, helpers) {
    const key = movementKey(p);
    const wrap = document.createElement("div");
    wrap.className = "vb-pc vb-chess"
      + (p.gote ? " ch-gote" : " ch-sente")
      + (p.promoted ? " ch-promoted" : "");
    if (helpers && helpers.pieceName) {
      wrap.title = helpers.pieceName(p);
    }

    const svg = svgEl("svg", { viewBox: "0 0 100 100", "aria-hidden": "true" });

    // Palette based on Owner (Light Ivory vs Deep Ebony) + Promoted (Crimson shift)
    let fillUrl, strokeCol, detailCol;
    if (!p.gote && !p.promoted) {
      fillUrl = "url(#ch-fill-b)";
      strokeCol = "#221910";
      detailCol = "#3a2c1e";
    } else if (!p.gote && p.promoted) {
      fillUrl = "url(#ch-fill-bp)";
      strokeCol = "#9c1915";
      detailCol = "#9c1915";
    } else if (p.gote && !p.promoted) {
      fillUrl = "url(#ch-fill-w)";
      strokeCol = "#120e0b";
      detailCol = "#efe0be";
    } else {
      fillUrl = "url(#ch-fill-wp)";
      strokeCol = "#2b0605";
      detailCol = "#fbe3a4";
    }

    const sc = iconScale(key);
    const g = svg.appendChild(svgEl("g", {
      transform: `translate(50 50) scale(${sc}) translate(-50 -50)`,
    }));

    const styleHelper = {
      P(tag, attrs) {
        return svgEl(tag, Object.assign({
          fill: fillUrl,
          stroke: strokeCol,
          "stroke-width": "3.6",
          "stroke-linejoin": "round",
          "stroke-linecap": "round",
        }, attrs));
      },
      D(tag, attrs) {
        return svgEl(tag, Object.assign({
          fill: "none",
          stroke: detailCol,
          "stroke-width": "2.8",
          "stroke-linejoin": "round",
          "stroke-linecap": "round",
        }, attrs));
      },
      A(tag, attrs) {
        return svgEl(tag, Object.assign({
          fill: detailCol,
          stroke: "none",
        }, attrs));
      },
    };

    const draw = ICONS[key] || ICONS.p;
    draw(g, styleHelper);

    // Subtle crisp outer halo on dark pieces so dark silhouettes always stay razor-sharp
    if (p.gote) {
      g.setAttribute("data-side", "gote");
    }

    // Promotion marker: distinct top-right golden-crimson seal medallion (+)
    // so promoted status is unmistakable even for colorblind viewers and
    // clearly separates e.g. Promoted Go-Between (+i) from original Elephant (e).
    if (p.promoted) {
      const badge = svg.appendChild(svgEl("g", { class: "ch-promo-badge" }));
      badge.appendChild(svgEl("circle", {
        cx: 83, cy: 17, r: 12.5,
        fill: p.gote ? "url(#ch-badge-gold)" : "#b51e19",
        stroke: p.gote ? "#4a0b09" : "#fff7e8",
        "stroke-width": "2.4",
      }));
      // Crisp '+' / 4-point star cross inside medallion
      badge.appendChild(svgEl("path", {
        d: "M83,10.5 V23.5 M76.5,17 H89.5",
        stroke: p.gote ? "#5b0d0a" : "#fff8e8",
        "stroke-width": "3.0",
        "stroke-linecap": "round",
      }));
    }

    wrap.appendChild(svg);
    return wrap;
  }

  // Build an interactive reference guide showing all 21 unpromoted pieces
  // and 7 unique promoted pieces for newcomers learning Chu Shogi.
  const BASE_ORDER = [
    ["k", "King", "玉将", null],
    ["q", "Queen", "奔王", null],
    ["n", "Lion", "獅子", null],
    ["d", "Dragon King", "龍王", "Soaring Eagle"],
    ["h", "Dragon Horse", "龍馬", "Horned Falcon"],
    ["r", "Rook", "飛車", "Dragon King"],
    ["b", "Bishop", "角行", "Dragon Horse"],
    ["o", "Kirin", "麒麟", "Lion"],
    ["x", "Phoenix", "鳳凰", "Queen"],
    ["e", "Drunk Elephant", "酔象", "Crown Prince"],
    ["g", "Gold General", "金将", "Rook"],
    ["s", "Silver General", "銀将", "Vertical Mover"],
    ["c", "Copper General", "銅将", "Side Mover"],
    ["f", "Ferocious Leopard", "猛豹", "Bishop"],
    ["t", "Blind Tiger", "盲虎", "Flying Stag"],
    ["v", "Vertical Mover", "竪行", "Flying Ox"],
    ["m", "Side Mover", "横行", "Free Boar"],
    ["a", "Reverse Chariot", "反車", "Whale"],
    ["l", "Lance", "香車", "White Horse"],
    ["i", "Go-Between", "仲人", "Drunk Elephant"],
    ["p", "Pawn", "歩兵", "Gold (Tokin)"],
  ];

  const PROMO_UNIQUE = [
    ["e", "Crown Prince", "太子", "from Elephant"],
    ["d", "Soaring Eagle", "飛鷲", "from Dragon King"],
    ["h", "Horned Falcon", "角鷹", "from Dragon Horse"],
    ["v", "Flying Ox", "飛牛", "from Vertical Mover"],
    ["m", "Free Boar", "奔猪", "from Side Mover"],
    ["t", "Flying Stag", "飛鹿", "from Blind Tiger"],
    ["a", "Whale", "鯨鯢", "from Rev. Chariot"],
    ["l", "White Horse", "白駒", "from Lance"],
  ];

  function buildLegendContent(isJa, helpers) {
    const frag = document.createDocumentFragment();

    const note = document.createElement("p");
    note.className = "ch-legend-note";
    note.textContent = isJa
      ? "先手＝白（象牙色）、後手＝黒（黒檀色）。成駒は移動先のアイコンに赤の装飾と右上の「＋」印が付きます（例：成仲人は酔象アイコン＋赤印で元の酔象と区別できます）。"
      : "Light ivory = Sente (bottom), dark ebony = Gote (top). Promoted pieces show the icon of how they currently move, with a crimson accent and a top-right (+) seal — so e.g. a Promoted Go-Between (moves as Elephant) is easily distinguished from an unpromoted Drunk Elephant.";
    frag.appendChild(note);

    const h1 = document.createElement("h3");
    h1.textContent = isJa ? "基本の21種" : "21 Base Pieces";
    frag.appendChild(h1);

    const grid1 = document.createElement("div");
    grid1.className = "ch-legend-grid";
    for (const [code, en, ja, promoTo] of BASE_ORDER) {
      const card = document.createElement("div");
      card.className = "ch-legend-item";
      const iconBox = document.createElement("div");
      iconBox.className = "ch-legend-icons";
      iconBox.appendChild(createChessPieceNode({ code, promoted: false, gote: false }, helpers));
      iconBox.appendChild(createChessPieceNode({ code, promoted: false, gote: true }, helpers));
      const meta = document.createElement("div");
      meta.className = "ch-legend-meta";
      const name = document.createElement("div");
      name.className = "ch-legend-name";
      name.textContent = isJa ? `${ja} (${en})` : en;
      meta.appendChild(name);
      if (promoTo) {
        const sub = document.createElement("div");
        sub.className = "ch-legend-sub";
        sub.textContent = `→ ${promoTo}`;
        meta.appendChild(sub);
      }
      card.appendChild(iconBox);
      card.appendChild(meta);
      grid1.appendChild(card);
    }
    frag.appendChild(grid1);

    const h2 = document.createElement("h3");
    h2.textContent = isJa ? "成駒専用アイコン（8種）" : "Unique Promoted Icons (8)";
    frag.appendChild(h2);

    const grid2 = document.createElement("div");
    grid2.className = "ch-legend-grid";
    for (const [code, en, ja, fromTxt] of PROMO_UNIQUE) {
      const card = document.createElement("div");
      card.className = "ch-legend-item";
      const iconBox = document.createElement("div");
      iconBox.className = "ch-legend-icons";
      iconBox.appendChild(createChessPieceNode({ code, promoted: true, gote: false }, helpers));
      iconBox.appendChild(createChessPieceNode({ code, promoted: true, gote: true }, helpers));
      const meta = document.createElement("div");
      meta.className = "ch-legend-meta";
      const name = document.createElement("div");
      name.className = "ch-legend-name";
      name.textContent = isJa ? `${ja} (${en})` : en;
      const sub = document.createElement("div");
      sub.className = "ch-legend-sub";
      sub.textContent = fromTxt;
      meta.appendChild(name);
      meta.appendChild(sub);
      card.appendChild(iconBox);
      card.appendChild(meta);
      grid2.appendChild(card);
    }
    frag.appendChild(grid2);

    return frag;
  }

  window.ChuChessPieces = {
    createChessDefsSvg,
    createChessPieceNode,
    buildLegendContent,
    movementKey,
  };
})();
