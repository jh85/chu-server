// The game page: shared 12x12 SFEN/USI game engine, move list, clocks, live
// SSE stream (/game/<id>/events), and the default Viewer A board renderer.
// Viewer B registers window.ChuViewerRenderer before this script runs to
// customize board/piece rendering, animations, sound effects, flip, and replay
// without duplicating any game logic or adding overhead to Viewer A.
(() => {
  "use strict";
  const el = (id) => document.getElementById(id);
  const data = JSON.parse(el("game-data").textContent);
  const isJa = (data.lang || document.documentElement.lang || "en") === "ja";
  const isViewerB = data.viewer === "b";

  const RANKS_JA = ["一", "二", "三", "四", "五", "六", "七", "八", "九", "十", "十一", "十二"];
  const CLOCK_USED = isJa ? "消費時間" : "Used";
  const CLOCK_REMAINING = isJa ? "残り時間" : "Remaining";
  const CLOCK_BYOYOMI = isJa ? "秒読み" : "Byoyomi";

  // Lishogi letters (lowercase = gote); "+" marks a promoted piece.
  const NAME = {
    p: "Pawn", l: "Lance", i: "Go-Between", a: "Reverse Chariot", m: "Side Mover", v: "Vertical Mover",
    c: "Copper General", s: "Silver General", f: "Ferocious Leopard", t: "Blind Tiger", g: "Gold General",
    e: "Drunk Elephant", b: "Bishop", r: "Rook", h: "Dragon Horse", d: "Dragon King", o: "Kirin",
    x: "Phoenix", k: "King", n: "Lion", q: "Queen",
  };
  const PNAME = {
    p: "Tokin (Gold)", l: "White Horse", i: "Drunk Elephant", a: "Whale", m: "Free Boar", v: "Flying Ox",
    c: "Side Mover", s: "Vertical Mover", f: "Bishop", t: "Flying Stag", g: "Rook", b: "Dragon Horse",
    r: "Dragon King", h: "Horned Falcon", d: "Soaring Eagle", o: "Lion", x: "Queen", e: "Crown Prince",
  };
  const KANJI = {
    p: "歩", l: "香", i: "仲", a: "反", m: "横", v: "竪", c: "銅", s: "銀", f: "豹", t: "虎", g: "金",
    e: "象", b: "角", r: "飛", h: "馬", d: "龍", o: "麒", x: "鳳", k: "玉", n: "獅", q: "奔",
  };
  const PKANJI = {
    p: "と", l: "駒", i: "象", a: "鯨", m: "猪", v: "牛", c: "横", s: "竪", f: "角", t: "鹿", g: "飛",
    b: "馬", r: "龍", h: "鷹", d: "鷲", o: "獅", x: "奔", e: "太",
  };
  const NAME_JA = {
    p: "歩兵", l: "香車", i: "仲人", a: "反車", m: "横行", v: "竪行", c: "銅将", s: "銀将", f: "猛豹", t: "盲虎", g: "金将",
    e: "酔象", b: "角行", r: "飛車", h: "龍馬", d: "龍王", o: "麒麟", x: "鳳凰", k: "玉将", n: "獅子", q: "奔王",
  };
  const PNAME_JA = {
    p: "と金", l: "白駒", i: "酔象", a: "鯨鯢", m: "奔猪", v: "飛牛", c: "横行", s: "竪行", f: "角行", t: "飛鹿", g: "飛車",
    b: "龍馬", r: "龍王", h: "角鷹", d: "飛鷲", o: "獅子", x: "奔王", e: "太子",
  };

  /** SFEN board field -> 12 ranks (a..l) of 12 cells (file 12 first); null = empty. */
  function parseBoard(sfen) {
    const ranks = sfen.split(" ")[0].split("/");
    return ranks.map((row) => {
      const cells = [];
      for (let i = 0; i < row.length; ) {
        const digits = /^\d+/.exec(row.slice(i));
        if (digits) {
          for (let k = 0; k < Number(digits[0]); k++) cells.push(null);
          i += digits[0].length;
          continue;
        }
        let promoted = false;
        if (row[i] === "+") { promoted = true; i++; }
        const ch = row[i++];
        cells.push({ code: ch.toLowerCase(), promoted, gote: ch === ch.toLowerCase() });
      }
      return cells;
    });
  }

  /** Squares named in a USI move, e.g. "7e7f7g" -> [[row, col], ...]. */
  function squares(usi) {
    return [...(usi || "").matchAll(/(\d{1,2})([a-l])/g)].map((m) => [m[2].charCodeAt(0) - 97, 12 - Number(m[1])]);
  }

  /** Analyze a move from before/after board matrices and USI notation. */
  function analyzeMove(beforeRows, afterRows, usi) {
    const sq = squares(usi);
    if (sq.length < 2) return null;
    const from = sq[0];
    const mid = sq.length === 3 ? sq[1] : null;
    const to = sq[sq.length - 1];
    const promoted = (usi || "").endsWith("+");
    const pieceBefore = (beforeRows[from[0]] || [])[from[1]] || null;
    const pieceAfter = (afterRows[to[0]] || [])[to[1]] || pieceBefore;
    const isReturn = mid !== null && to[0] === from[0] && to[1] === from[1];
    const capturedMid = mid ? ((beforeRows[mid[0]] || [])[mid[1]] || null) : null;
    const capturedTo = isReturn ? null : ((beforeRows[to[0]] || [])[to[1]] || null);
    const isIgui = isReturn && !!capturedMid;
    const isJitto = isReturn && !capturedMid;
    const isDoubleCapture = Boolean(capturedMid && capturedTo);
    let isJump = false;
    if (!mid && pieceBefore) {
      const dr = to[0] - from[0], dc = to[1] - from[1];
      const adr = Math.abs(dr), adc = Math.abs(dc);
      const fwd = pieceBefore.gote ? 1 : -1;
      const code = pieceBefore.code;
      const prom = pieceBefore.promoted;
      if (!prom && code === "o" && ((adr === 2 && adc === 0) || (adr === 0 && adc === 2))) isJump = true;
      else if (!prom && code === "x" && adr === 2 && adc === 2) isJump = true;
      else if ((code === "n" || (prom && code === "o")) && Math.max(adr, adc) === 2) isJump = true;
      else if (prom && code === "h" && dr === 2 * fwd && adc === 0) isJump = true;
      else if (prom && code === "d" && dr === 2 * fwd && adc === 2) isJump = true;
    }
    return {
      usi, sq, from, mid, to, promoted,
      pieceBefore, pieceAfter,
      capturedMid, capturedTo,
      isReturn, isIgui, isJitto, isDoubleCapture, isJump,
    };
  }

  function jaSqLabel(r, c) {
    return `${12 - c}${RANKS_JA[r]}`;
  }

  function formatJaMove(side, usi, sfenBefore, prevDest) {
    const sym = side === "b" ? "▲" : "△";
    const sq = squares(usi);
    if (sq.length < 2) return { text: sym + usi, dest: null };
    const rows = parseBoard(sfenBefore);
    const from = sq[0];
    const p = (rows[from[0]] || [])[from[1]];
    if (!p) return { text: sym + usi, dest: sq[sq.length - 1] };
    const piece = (p.promoted ? PNAME_JA : NAME_JA)[p.code] || p.code;
    const prom = (usi || "").endsWith("+") ? "成" : "";
    if (sq.length === 3) {
      const mid = sq[1], to = sq[2];
      if (to[0] === from[0] && to[1] === from[1]) {
        const midPiece = (rows[mid[0]] || [])[mid[1]];
        const note = midPiece ? `(${jaSqLabel(mid[0], mid[1])}居食い)` : "(じっと)";
        return { text: `${sym}${jaSqLabel(to[0], to[1])}${piece}${note}`, dest: to };
      }
      return { text: `${sym}${jaSqLabel(mid[0], mid[1])}・${jaSqLabel(to[0], to[1])}${piece}${prom}`, dest: to };
    }
    const to = sq[1];
    const same = prevDest && prevDest[0] === to[0] && prevDest[1] === to[1];
    const destStr = same ? "同" : jaSqLabel(to[0], to[1]);
    return { text: `${sym}${destStr}${piece}${prom}`, dest: to };
  }

  function fmtElapsed(ms) {
    const v = Math.max(0, Math.round(Number(ms) || 0));
    const whole = Math.floor(v / 1000);
    const frac = v % 1000;
    const unit = isJa ? "秒" : " sec";
    if (frac === 0) return `${whole}${unit}`;
    if (frac % 100 === 0) return `${whole}.${frac / 100}${unit}`;
    if (frac % 10 === 0) return `${whole}.${String(frac / 10).padStart(2, "0")}${unit}`;
    return `${whole}.${String(frac).padStart(3, "0")}${unit}`;
  }

  // ---- move hints -------------------------------------------------------
  // Pseudo-legal destinations for the piece on (r, c): its movement pattern
  // with blocking, own pieces excluded. Jumps (lion, kirin, phoenix and the
  // falcon/eagle lion strides) ignore blocking. Check and lion-capture
  // restrictions are not considered; this is a viewing aid, not the referee.
  function genHints(rows, r, c) {
    const p = (rows[r] || [])[c];
    if (!p) return [];
    const fwd = p.gote ? 1 : -1;
    const inside = (rr, cc) => rr >= 0 && rr < 12 && cc >= 0 && cc < 12;
    const dests = [];
    const step = (rr, cc) => {
      if (!inside(rr, cc)) return;
      const q = rows[rr][cc];
      if (q && q.gote === p.gote) return;
      dests.push([rr, cc]);
    };
    const slide = (dr, dc) => {
      let rr = r + dr, cc = c + dc;
      while (inside(rr, cc)) {
        const q = rows[rr][cc];
        if (q && q.gote === p.gote) break;
        dests.push([rr, cc]);
        if (q) break;
        rr += dr; cc += dc;
      }
    };
    const ORTH = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    const DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
    const KING = ORTH.concat(DIAG);
    const steps = (list) => list.forEach(([dr, dc]) => step(r + dr, c + dc));
    const slides = (list) => list.forEach(([dr, dc]) => slide(dr, dc));

    // Promoted pieces that move exactly as another piece share its key.
    let key = p.code;
    if (p.promoted) {
      if (p.code === "p") key = "g"; // tokin moves as gold
      else if (p.code === "i") key = "e"; // go-between promotes to elephant
      else if (p.code === "c") key = "m";
      else if (p.code === "s") key = "v";
      else if (p.code === "f") key = "b";
      else if (p.code === "g") key = "r";
      else if (p.code === "b") key = "h";
      else if (p.code === "r") key = "d";
      else if (p.code === "o") key = "n";
      else if (p.code === "x") key = "q";
      else if (p.code === "e") key = "k"; // prince moves as king
      else key = "+" + p.code; // white horse, whale, boar, ox, stag, falcon, eagle
    }

    switch (key) {
      case "p": steps([[fwd, 0]]); break;
      case "l": slides([[fwd, 0]]); break;
      case "i": steps([[fwd, 0], [-fwd, 0]]); break;
      case "a": slides([[fwd, 0], [-fwd, 0]]); break;
      case "m": slides([[0, 1], [0, -1]]); steps([[fwd, 0], [-fwd, 0]]); break;
      case "v": slides([[fwd, 0], [-fwd, 0]]); steps([[0, 1], [0, -1]]); break;
      case "c": steps([[fwd, 0], [fwd, 1], [fwd, -1], [-fwd, 0]]); break;
      case "s": steps([[fwd, 0], [fwd, 1], [fwd, -1], [-fwd, 1], [-fwd, -1]]); break;
      case "f": steps([[fwd, 0], [-fwd, 0], [fwd, 1], [fwd, -1], [-fwd, 1], [-fwd, -1]]); break;
      case "t": steps(KING.filter(([dr, dc]) => !(dr === fwd && dc === 0))); break;
      case "g": steps([[fwd, 0], [-fwd, 0], [0, 1], [0, -1], [fwd, 1], [fwd, -1]]); break;
      case "e": steps(KING.filter(([dr, dc]) => !(dr === -fwd && dc === 0))); break;
      case "b": slides(DIAG); break;
      case "r": slides(ORTH); break;
      case "h": slides(DIAG); steps(ORTH); break;
      case "d": slides(ORTH); steps(DIAG); break;
      case "o": steps(DIAG); steps([[2, 0], [-2, 0], [0, 2], [0, -2]]); break;
      case "x": steps(ORTH); steps([[2, 2], [2, -2], [-2, 2], [-2, -2]]); break;
      case "k": steps(KING); break;
      case "n":
        for (let dr = -2; dr <= 2; dr++) for (let dc = -2; dc <= 2; dc++) {
          if (dr || dc) step(r + dr, c + dc);
        }
        break;
      case "q": slides(KING); break;
      case "+l": slides([[fwd, 0], [-fwd, 0], [fwd, 1], [fwd, -1]]); break;
      case "+a": slides([[fwd, 0], [-fwd, 0], [-fwd, 1], [-fwd, -1]]); break;
      case "+m": slides(DIAG); slides([[0, 1], [0, -1]]); break;
      case "+v": slides(DIAG); slides([[1, 0], [-1, 0]]); break;
      case "+t": slides([[1, 0], [-1, 0]]); steps(KING); break;
      case "+h":
        slides(DIAG); slides([[-fwd, 0], [0, 1], [0, -1]]);
        steps([[fwd, 0], [2 * fwd, 0]]);
        break;
      case "+d":
        slides(ORTH); slides([[-fwd, 1], [-fwd, -1]]);
        steps([[fwd, 1], [fwd, -1], [2 * fwd, 2], [2 * fwd, -2]]);
        break;
      default: break;
    }
    return dests;
  }

  const AMBIGUOUS_PROMO = new Set(["i", "c", "s", "f", "g", "b", "r", "o", "x"]);
  function pieceShortName(p) {
    const letter = (p.promoted ? "+" : "") + (p.gote ? p.code : p.code.toUpperCase());
    if (isJa) {
      const base = (p.promoted ? PNAME_JA : NAME_JA)[p.code] || letter;
      const note = (p.promoted && AMBIGUOUS_PROMO.has(p.code)) ? `（成${NAME_JA[p.code]}）` : "";
      return base + note;
    }
    const base = (p.promoted ? PNAME : NAME)[p.code] || letter;
    const note = (p.promoted && AMBIGUOUS_PROMO.has(p.code)) ? ` (promoted ${NAME[p.code]})` : "";
    return base + note;
  }

  function pieceName(p) {
    if (isJa) return (p.gote ? "後手 " : "先手 ") + pieceShortName(p);
    return (p.gote ? "Gote " : "Sente ") + pieceShortName(p);
  }

  function updateSelInfo() {
    const info = document.getElementById("sel-info");
    if (!info) return;
    if (!sel) {
      if (renderer.updateSelection) renderer.updateSelection(null, 0);
      else info.textContent = "";
      return;
    }
    const rows = parseBoard(positions[cur]);
    const p = (rows[sel[0]] || [])[sel[1]];
    if (!p) {
      sel = null;
      if (renderer.updateSelection) renderer.updateSelection(null, 0);
      else info.textContent = "";
      return;
    }
    const n = genHints(rows, sel[0], sel[1]).length;
    if (renderer.updateSelection) {
      renderer.updateSelection(p, n);
      return;
    }
    if (isJa) {
      info.textContent = `${pieceName(p)} · 移動候補 ${n}`;
    } else {
      info.textContent = `${pieceName(p)} · ${n} move${n === 1 ? "" : "s"}`;
    }
  }

  let kanji = true;
  try { kanji = localStorage.getItem("chu-pieces") !== "letters"; } catch (_) { /* storage blocked */ }

  // The game: positions[0] is the start, positions[k] after move k.
  let positions = [];
  let moves = [];
  let cur = 0;
  let follow = true;
  // Selected square [row, col] or null; viewing only, cleared on navigation.
  let sel = null;

  const board = el("board");

  // ---- Default Viewer A renderer ----------------------------------------
  const SVG_NS = "http://www.w3.org/2000/svg";
  function makePieceOutline() {
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("class", "pc-outline");
    svg.setAttribute("viewBox", "0 0 100 100");
    svg.setAttribute("aria-hidden", "true");
    const poly = document.createElementNS(SVG_NS, "polygon");
    poly.setAttribute("points", "50,6 82,16 89,93 11,93 18,16");
    svg.appendChild(poly);
    return svg;
  }

  const viewerARenderer = {
    render() {
      const rows = parseBoard(positions[cur]);
      const hot = new Set(cur > 0 ? squares(moves[cur - 1].usi).map(([r, c]) => r * 12 + c) : []);
      let hints = new Map();
      if (sel) {
        const p = (rows[sel[0]] || [])[sel[1]];
        if (!p) sel = null;
        else hints = new Map(genHints(rows, sel[0], sel[1]).map(([r, c]) => [r * 12 + c, !!rows[r][c]]));
      }
      const grid = document.createElement("div");
      grid.className = "grid";
      const label = (text, cls) => {
        const d = grid.appendChild(document.createElement("div"));
        d.className = cls;
        d.textContent = text;
      };
      for (let f = 12; f >= 1; f--) label(f, "coord");
      label("", "coord");
      rows.forEach((cells, r) => {
        cells.forEach((p, c) => {
          const k = r * 12 + c;
          const sq = grid.appendChild(document.createElement("div"));
          sq.className = "sq"
            + (hot.has(k) ? " hot" : "")
            + (sel && sel[0] === r && sel[1] === c ? " sel" : "")
            + (hints.has(k) ? " hint" + (hints.get(k) ? " capture" : "") : "");
          sq.addEventListener("click", () => onSquare(r, c));
          if (!p) return;
          const span = sq.appendChild(document.createElement("span"));
          span.className = "pc" + (p.gote ? " gote" : "") + (p.promoted ? " promoted" : "") + (kanji ? " kanji" : "");
          span.title = pieceName(p);
          span.appendChild(makePieceOutline());
          const glyph = span.appendChild(document.createElement("span"));
          glyph.className = "pc-label";
          const letter = (p.promoted ? "+" : "") + (p.gote ? p.code : p.code.toUpperCase());
          glyph.textContent = kanji ? (p.promoted ? PKANJI : KANJI)[p.code] || letter : letter;
        });
        label(isJa ? RANKS_JA[r] : String.fromCharCode(97 + r), "coord rank");
      });
      board.replaceChildren(grid);
    },
  };

  const renderer = (isViewerB && window.ChuViewerRenderer) ? window.ChuViewerRenderer : viewerARenderer;

  function syncLinks() {
    const sw = el("viewer-switch");
    if (sw && data.game_id) {
      const targetViewer = isViewerB ? "a" : "b";
      const base = `/game/${encodeURIComponent(data.game_id)}`;
      if (targetViewer === "b") {
        sw.href = `${base}?viewer=b&ply=${cur}`;
      } else {
        sw.href = `${base}?ply=${cur}`;
      }
    }
    if (data.game_id) {
      const path = isViewerB
        ? `/game/${data.game_id}?viewer=b&ply=${cur}`
        : `/game/${data.game_id}?ply=${cur}`;
      const enc = encodeURIComponent(path).replace(/%2F/g, "/");
      document.querySelectorAll("header nav.lang a").forEach((a) => {
        const m = a.getAttribute("href") && a.getAttribute("href").match(/^(\/lang\/(?:ja|en))\?/);
        if (m) a.setAttribute("href", `${m[1]}?next=${enc}`);
      });
    }
  }

  function updateChrome() {
    el("ply").textContent = cur === 0 ? (isJa ? "開始" : "start") : `${cur} / ${moves.length}`;
    document.querySelectorAll("#moves li").forEach((li, k) => li.classList.toggle("cur", k === cur - 1));
    updateSelInfo();
    syncLinks();
  }

  function drawBoard(transition) {
    renderer.render(transition || { type: "instant" });
    updateChrome();
  }

  function onSquare(r, c) {
    const rows = parseBoard(positions[cur]);
    if (sel) {
      if (sel[0] === r && sel[1] === c) { sel = null; drawBoard({ type: "instant", source: "sel" }); return; }
      const targets = new Set(genHints(rows, sel[0], sel[1]).map(([rr, cc]) => rr * 12 + cc));
      if (targets.has(r * 12 + c)) { sel = null; drawBoard({ type: "instant", source: "sel" }); return; } // viewing only
    }
    sel = rows[r][c] ? [r, c] : null;
    drawBoard({ type: "instant", source: "sel" });
  }

  const list = el("moves");
  function drawMoves() {
    let prevDest = null;
    list.replaceChildren(...moves.map((m, k) => {
      const li = document.createElement("li");
      li.className = m.side === "b" ? "sente" : "gote";
      li.dataset.usi = m.usi;
      const textSpan = li.appendChild(document.createElement("span"));
      textSpan.className = "mv-text";
      if (isJa) {
        const ja = formatJaMove(m.side, m.usi, positions[k], prevDest);
        prevDest = ja.dest;
        const lead = ja.text.slice(0, 1);
        if (lead === "▲" || lead === "△") {
          const mark = textSpan.appendChild(document.createElement("span"));
          mark.className = "mark ja-mark";
          mark.textContent = lead;
          textSpan.appendChild(document.createTextNode(ja.text.slice(1)));
        } else {
          textSpan.textContent = ja.text;
        }
      } else {
        const mark = textSpan.appendChild(document.createElement("span"));
        mark.className = "mark";
        mark.textContent = m.side === "b" ? "☗" : "☖";
        textSpan.appendChild(document.createTextNode(m.usi));
      }
      const timeSpan = li.appendChild(document.createElement("span"));
      timeSpan.className = "mv-time";
      timeSpan.textContent = fmtElapsed(m.elapsed_ms);
      li.addEventListener("click", () => {
        if (renderer.onUserNavigate) renderer.onUserNavigate();
        const target = k + 1;
        go(target, { animate: Math.abs(target - cur) === 1, source: "list" });
      });
      return li;
    }));
  }

  function go(k, opts) {
    const o = opts || {};
    const prev = cur;
    const nk = Math.max(0, Math.min(moves.length, k));
    if (nk !== cur) sel = null;
    cur = nk;
    follow = cur === moves.length;

    let transition = { type: "instant", source: o.source || "jump" };
    if (o.animate && Math.abs(nk - prev) === 1) {
      const direction = nk > prev ? 1 : -1;
      const moveIdx = direction === 1 ? nk - 1 : prev - 1;
      const mv = moves[moveIdx];
      if (mv) {
        const beforeRows = parseBoard(positions[moveIdx]);
        const afterRows = parseBoard(positions[moveIdx + 1]);
        const moveInfo = analyzeMove(beforeRows, afterRows, mv.usi);
        transition = {
          type: "step",
          direction,
          fromPly: prev,
          toPly: nk,
          move: mv,
          beforeRows,
          afterRows,
          moveInfo,
          source: o.source || "step",
        };
      }
    }

    drawBoard(transition);
    // Keep the current move visible by scrolling the list, never the page.
    const li = list.children[Math.max(0, cur - 1)];
    if (li) {
      const top = li.offsetTop, bottom = top + li.offsetHeight;
      if (top < list.scrollTop) list.scrollTop = top;
      else if (bottom > list.scrollTop + list.clientHeight) list.scrollTop = bottom - list.clientHeight;
    }
  }

  // Initialize pluggable renderer if present.
  if (renderer.init) {
    renderer.init({
      data,
      isJa,
      boardEl: board,
      helpers: {
        parseBoard, squares, genHints, pieceName, pieceShortName, analyzeMove,
        KANJI, PKANJI, NAME, PNAME, NAME_JA, PNAME_JA, RANKS_JA,
      },
      getState: () => ({ positions, moves, cur, follow, sel, kanji }),
      actions: {
        go,
        onSquare,
        setSel: (s) => { sel = s; drawBoard({ type: "instant", source: "sel" }); },
        redraw: () => drawBoard({ type: "instant", source: "redraw" }),
      },
    });
  }

  document.querySelectorAll("[data-step]").forEach((b) => b.addEventListener("click", () => {
    if (renderer.onUserNavigate) renderer.onUserNavigate();
    const step = b.dataset.step;
    if (step === "first") go(0, { animate: false, source: "jump" });
    else if (step === "back") go(cur - 1, { animate: true, source: "step" });
    else if (step === "fwd") go(cur + 1, { animate: true, source: "step" });
    else go(moves.length, { animate: false, source: "jump" });
  }));
  document.addEventListener("keydown", (e) => {
    if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA" || e.target.tagName === "SELECT")) return;
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      if (renderer.onUserNavigate) renderer.onUserNavigate();
      go(cur - 1, { animate: true, source: "step" });
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      if (renderer.onUserNavigate) renderer.onUserNavigate();
      go(cur + 1, { animate: true, source: "step" });
    } else if (e.key === "Home") {
      e.preventDefault();
      if (renderer.onUserNavigate) renderer.onUserNavigate();
      go(0, { animate: false, source: "jump" });
    } else if (e.key === "End") {
      e.preventDefault();
      if (renderer.onUserNavigate) renderer.onUserNavigate();
      go(moves.length, { animate: false, source: "jump" });
    } else if (e.key === "Escape" && sel) {
      sel = null;
      drawBoard({ type: "instant", source: "sel" });
    } else if (renderer.onKeyDown && renderer.onKeyDown(e)) {
      e.preventDefault();
    }
  });
  const piecesBtn = el("pieces");
  if (piecesBtn) {
    piecesBtn.addEventListener("click", () => {
      kanji = !kanji;
      try { localStorage.setItem("chu-pieces", kanji ? "kanji" : "letters"); } catch (_) { /* storage blocked */ }
      drawBoard({ type: "instant", source: "pieces" });
    });
  }

  // ---- clocks
  const clockEl = { b: el("clock-b"), w: el("clock-w") };
  function fmt(ms) {
    const s = Math.max(0, Math.ceil(ms / 1000));
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), ss = s % 60;
    const two = (n) => String(n).padStart(2, "0");
    return h > 0 ? `${h}:${two(m)}:${two(ss)}` : `${m}:${two(ss)}`;
  }
  // Live clock: main times at the start of the turn, the side to move, and
  // how much of the turn was used at `t0`.
  let clock = null;
  function tick() {
    if (!clock) return;
    for (const side of ["b", "w"]) {
      let main = clock.remaining[side === "b" ? 0 : 1];
      let text;
      const running = clock.running && side === clock.toMove;
      if (running) main -= clock.used + (performance.now() - clock.t0);
      if (main >= 0 || clock.byoyomi === 0) text = `${CLOCK_REMAINING} ${fmt(main)}`;
      else text = `${CLOCK_BYOYOMI} ${fmt(clock.byoyomi + main)}`;
      clockEl[side].textContent = text;
      clockEl[side].classList.toggle("running", running);
    }
  }
  setInterval(tick, 200);

  // ---- data
  let firstLoad = true;
  function load(initial, ms) {
    positions = [initial, ...ms.map((m) => m.sfen)];
    moves = ms.map((m) => ({ side: m.side, usi: m.usi, elapsed_ms: m.elapsed_ms }));
    drawMoves();
    let target = follow ? moves.length : cur;
    if (firstLoad && data.initial_ply !== null && data.initial_ply !== undefined) {
      target = Math.max(0, Math.min(moves.length, Number(data.initial_ply)));
    }
    firstLoad = false;
    go(target, { animate: false, source: "init" });
  }

  const status = el("status");
  if (!data.live) {
    load(data.initial_sfen, data.moves);
    clockEl.b.textContent = `${CLOCK_USED} ${fmt(data.used_ms[0])}`;
    clockEl.w.textContent = `${CLOCK_USED} ${fmt(data.used_ms[1])}`;
    return;
  }

  function fromState(st) {
    load(st.initial_sfen, st.moves);
    clock = {
      remaining: st.remaining_ms, toMove: st.to_move, used: st.turn_used_ms, t0: performance.now(),
      byoyomi: st.byoyomi_ms, running: st.started,
    };
    status.textContent = st.started ? "live" : "starting";
    tick();
  }
  fromState(data.state);

  let es = null;
  function connect() {
    es = new EventSource(data.events);
    es.addEventListener("state", (e) => fromState(JSON.parse(e.data)));
    es.addEventListener("start", () => {
      Object.assign(clock, { running: true, used: 0, t0: performance.now() });
      status.textContent = "live";
    });
    es.addEventListener("move", (e) => {
      const ev = JSON.parse(e.data);
      if (ev.ply !== moves.length + 1) { es.close(); connect(); return; } // missed one: start over
      positions.push(ev.sfen);
      moves.push({ side: ev.side, usi: ev.usi, elapsed_ms: ev.elapsed_ms });
      const atEnd = follow;
      drawMoves();
      go(atEnd ? moves.length : cur, { animate: atEnd, source: "live" });
      Object.assign(clock, { remaining: ev.remaining_ms, toMove: ev.side === "b" ? "w" : "b", used: 0, t0: performance.now() });
      tick();
    });
    es.addEventListener("end", (e) => {
      const ev = JSON.parse(e.data);
      es.close();
      clock.running = false;
      tick();
      const score = ev.winner === "sente" ? "1–0" : ev.winner === "gote" ? "0–1" : ev.reason === "#CHUDAN" ? "void" : "½–½";
      status.textContent = `${score} ${ev.reason.replace("#", "").toLowerCase().replace(/_/g, " ")}`;
      status.classList.remove("live");
    });
    es.addEventListener("resync", () => { es.close(); connect(); });
    es.addEventListener("gone", () => { es.close(); location.reload(); });
  }
  connect();
})();
