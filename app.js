(function () {
  "use strict";

  // ---------------- referências do DOM ----------------
  const $ = (id) => document.getElementById(id);
  const setupEl = $("setup");
  const gameEl = $("game");
  const inDividend = $("in-dividend");
  const inDivisor = $("in-divisor");
  const setupError = $("setup-error");
  const grid = $("work-grid");
  const instructionEl = $("instruction");
  const feedbackEl = $("feedback");
  const choiceButtons = $("choice-buttons");
  const tabuadaEl = $("tabuada");

  const DIVIDEND_ROW = 1;
  const QUOTIENT_ROW = 2;

  let S = null;

  // ---------------- estado ----------------
  function newState(digits, intLen, divisor) {
    return {
      divisor,
      digits: digits.slice(),   // array de chars (cresce com decimais)
      intLen,                   // qtd de dígitos inteiros do dividendo
      divisorLen: String(divisor).length,
      nextIndex: 0,             // próximo dígito do dividendo a baixar
      workingValue: 0,          // número que estamos dividindo agora
      workingStartCol: 0,
      workingEndCol: -1,
      currentRow: DIVIDEND_ROW, // linha onde está o valor de trabalho atual
      nextRow: QUOTIENT_ROW,    // próxima linha livre p/ produto/resto
      quotientStarted: false,
      hasComma: false,
      cells: [],                // {row, col, char, cls, fresh}
      quotientTokens: [],       // {type:'digit'|'comma', char}
      phase: "quotient",        // quotient | subtraction | choice | done
      expectedQuotient: 0,
      pendingProduct: 0,
      activeSub: null,          // {row, endCol, maxDigits, expected}
      maxCol: 0,
    };
  }

  function addCell(row, col, char, cls, fresh) {
    S.cells.push({ row, col, char, cls: cls || "", fresh: !!fresh });
    if (col > S.maxCol) S.maxCol = col;
  }

  function quotientString() {
    return S.quotientTokens.map((t) => t.char).join("");
  }

  function dividendDisplay() {
    return S.digits.slice(0, S.intLen).join("");
  }

  // ---------------- início ----------------
  function startDivision(dividend, divisor) {
    const digits = String(dividend).split("");
    S = newState(digits, digits.length, divisor);

    // dividendo na linha 1
    for (let i = 0; i < digits.length; i++) {
      addCell(DIVIDEND_ROW, i, digits[i], "dividendo");
    }
    // divisor na linha 1, à direita da chave
    const dstr = String(divisor);
    for (let k = 0; k < dstr.length; k++) {
      let cls = "divisor bar-bottom";
      if (k === 0) cls += " bar-left";
      addCell(DIVIDEND_ROW, S.intLen + k, dstr[k], cls);
    }

    setFeedback("Vamos lá! 💪", "");
    startFirstStep();
  }

  function startFirstStep() {
    // forma o primeiro número de trabalho: menor prefixo >= divisor
    S.currentRow = DIVIDEND_ROW;
    S.workingStartCol = 0;
    let i = 0;
    let val = 0;
    while (i < S.intLen) {
      val = val * 10 + Number(S.digits[i]);
      i++;
      if (val >= S.divisor) break;
    }
    S.nextIndex = i;
    S.workingEndCol = i - 1;
    S.workingValue = val;

    if (val < S.divisor) {
      // dividendo menor que o divisor -> parte inteira do quociente é 0
      S.quotientTokens.push({ type: "digit", char: "0" });
      S.quotientStarted = true;
      if (val === 0) {
        finishExact();
      } else {
        // mostra o dividendo como "resto" numa linha ABAIXO do quociente
        // (não pode ser a linha do quociente, senão o zero decimal colide)
        S.currentRow = QUOTIENT_ROW + 1;
        S.nextRow = S.currentRow + 1;
        placeNumber(S.currentRow, S.workingEndCol, String(val), "resto", false);
        goChoice();
      }
      return;
    }
    askQuotient();
  }

  // coloca um número alinhado à direita terminando em endCol
  function placeNumber(row, endCol, str, cls, fresh) {
    const startCol = endCol - str.length + 1;
    for (let k = 0; k < str.length; k++) {
      addCell(row, startCol + k, str[k], cls, fresh);
    }
    return startCol;
  }

  // ---------------- passo do quociente ----------------
  function askQuotient() {
    S.phase = "quotient";
    S.expectedQuotient = Math.floor(S.workingValue / S.divisor);
    render();
  }

  function submitQuotient(q) {
    if (q !== S.expectedQuotient) return false;
    S.quotientTokens.push({ type: "digit", char: String(q) });
    S.quotientStarted = true;

    if (q === 0) {
      setFeedback("Isso! Não dá para dividir ainda — escrevemos 0 e baixamos o próximo número. ⬇️", "ok");
      bringDownOneAndAsk();
    } else {
      const product = q * S.divisor;
      S.pendingProduct = product;
      const pRow = S.nextRow++;
      renderProductRow(product, pRow);
      const rRow = S.nextRow++;
      const maxDigits = Math.max(String(S.divisor - 1).length, 1);
      S.activeSub = {
        row: rRow,
        endCol: S.workingEndCol,
        maxDigits: maxDigits,
        expected: S.workingValue - product,
      };
      S.phase = "subtraction";
      setFeedback(`Boa! ${q} × ${S.divisor} = ${product}. Agora faça a subtração. ✏️`, "ok");
      render();
    }
    return true;
  }

  // desenha a linha do produto (número a subtrair) com sinal e risco
  function renderProductRow(product, row) {
    const pstr = String(product);
    const endCol = S.workingEndCol;
    const startCol = endCol - pstr.length + 1;
    let minusCol = S.workingStartCol - 1;
    if (minusCol < -1) minusCol = -1;
    addCell(row, minusCol, "−", "produto sub sinal");
    for (let c = S.workingStartCol; c <= endCol; c++) {
      const ch = c >= startCol ? pstr[c - startCol] : "";
      addCell(row, c, ch, "produto sub");
    }
  }

  // ---------------- subtração ----------------
  function submitSubtraction(value) {
    if (!S.activeSub || value !== S.activeSub.expected) return false;
    const r = value;
    const row = S.activeSub.row;
    const endCol = S.activeSub.endCol;
    const startCol = placeNumber(row, endCol, String(r), "resto", false);

    S.currentRow = row;
    S.workingStartCol = startCol;
    S.workingEndCol = endCol;
    S.workingValue = r;
    if (S.nextRow <= row) S.nextRow = row + 1;
    S.activeSub = null;
    setFeedback("Subtração correta! 🎉", "ok");
    bringDownOneAndAsk();
    return true;
  }

  // baixa o próximo dígito (ou finaliza/oferece decimais)
  function bringDownOneAndAsk() {
    if (S.nextIndex >= S.digits.length) {
      if (S.workingValue === 0) finishExact();
      else goChoice();
      return;
    }
    const col = S.nextIndex;
    const ch = S.digits[col];
    addCell(S.currentRow, col, ch, "baixou", true);
    S.nextIndex++;
    S.workingEndCol = col;
    S.workingValue = S.workingValue * 10 + Number(ch);
    askQuotient();
  }

  // ---------------- escolha de continuar ----------------
  function goChoice() {
    S.phase = "choice";
    render();
  }

  function continueDecimals() {
    if (S.phase !== "choice") return;
    if (!S.hasComma) {
      if (S.quotientTokens.length === 0) {
        S.quotientTokens.push({ type: "digit", char: "0" });
      }
      S.quotientTokens.push({ type: "comma", char: "," });
      S.hasComma = true;
    }
    const col = S.digits.length;
    S.digits.push("0");
    addCell(S.currentRow, col, "0", "baixou", true);
    S.nextIndex = col + 1;
    S.workingEndCol = col;
    S.workingValue = S.workingValue * 10;
    askQuotient();
  }

  // ---------------- fim ----------------
  function finishExact() {
    S.phase = "done";
    render();
    instructionEl.innerHTML = "🎆 <b>Conta terminada!</b> Você dividiu certinho!";
    setFeedback(
      `${dividendDisplay()} ÷ ${S.divisor} = <b>${quotientString()}</b> 🌟`,
      "festa"
    );
    fireConfetti(true);
  }

  function stopWithRemainder() {
    S.phase = "done";
    render();
    instructionEl.innerHTML = "✅ <b>Muito bem!</b>";
    setFeedback(
      `${dividendDisplay()} ÷ ${S.divisor} = <b>${quotientString()}</b> com resto <b>${S.workingValue}</b> 🌟`,
      "festa"
    );
    fireConfetti(false);
  }

  // ---------------- instruções ----------------
  function updateInstruction() {
    if (S.phase === "quotient") {
      if (S.expectedQuotient === 0) {
        instructionEl.innerHTML = `O <b>${S.divisor}</b> cabe no <b>${S.workingValue}</b>? Não cabe! Então escreva <b>0</b> no quociente.`;
      } else {
        instructionEl.innerHTML = `Quantas vezes o <b>${S.divisor}</b> cabe no <b>${S.workingValue}</b>? Escreva no quociente. ➡️`;
      }
    } else if (S.phase === "subtraction") {
      instructionEl.innerHTML = `Agora faça <b>${S.workingValue} − ${S.pendingProduct}</b> e escreva o resultado embaixo. ⬇️`;
    } else if (S.phase === "choice") {
      if (!S.hasComma && S.quotientTokens.length === 1 && S.quotientTokens[0].char === "0") {
        instructionEl.innerHTML = `O divisor é maior que o dividendo! Quer achar as casas decimais (vírgula)? 🤓`;
      } else {
        instructionEl.innerHTML = `Sobrou um resto de <b>${S.workingValue}</b>. Quer continuar com a vírgula ou terminar? 🤔`;
      }
    }
  }

  // ---------------- render ----------------
  function render() {
    let maxC = S.maxCol;
    const qCount = S.quotientTokens.length + (S.phase === "quotient" ? 1 : 0);
    maxC = Math.max(maxC, S.intLen + qCount - 1);
    grid.style.gridTemplateColumns = `repeat(${maxC + 2}, var(--cell-w))`;
    grid.innerHTML = "";

    // células fixas (dividendo, divisor, produtos, restos, baixados)
    for (const c of S.cells) {
      const d = document.createElement("div");
      let cls = "cell " + c.cls;
      if (c.fresh) {
        cls += " cair";
        c.fresh = false;
      }
      d.className = cls;
      d.textContent = c.char;
      d.style.gridRow = c.row;
      d.style.gridColumn = c.col + 2;
      grid.appendChild(d);
    }

    // quociente (linha 2)
    for (let k = 0; k < S.quotientTokens.length; k++) {
      const t = S.quotientTokens[k];
      const d = document.createElement("div");
      let cls = "cell " + (t.type === "comma" ? "q-virgula" : "q-digit");
      if (k === 0) cls += " bar-left";
      d.className = cls;
      d.textContent = t.char;
      d.style.gridRow = QUOTIENT_ROW;
      d.style.gridColumn = (S.intLen + k) + 2;
      grid.appendChild(d);
    }

    let focusEl = null;

    // input do quociente
    if (S.phase === "quotient") {
      const col = S.intLen + S.quotientTokens.length;
      const inp = document.createElement("input");
      inp.type = "text";
      inp.inputMode = "numeric";
      inp.className = "quo-input";
      inp.maxLength = 1;
      inp.style.gridRow = QUOTIENT_ROW;
      inp.style.gridColumn = col + 2;
      inp.addEventListener("input", onQuoInput);
      grid.appendChild(inp);
      focusEl = inp;
    }

    // input da subtração
    if (S.phase === "subtraction" && S.activeSub) {
      const a = S.activeSub;
      const inp = document.createElement("input");
      inp.type = "text";
      inp.inputMode = "numeric";
      inp.className = "sub-input";
      inp.maxLength = a.maxDigits + 1;
      const startGrid = (a.endCol + 2) - a.maxDigits + 1;
      inp.style.gridRow = a.row;
      inp.style.gridColumn = `${startGrid} / span ${a.maxDigits}`;
      inp.addEventListener("input", onSubInput);
      inp.addEventListener("keydown", function (e) {
        if (e.key === "Enter") onSubInput.call(inp);
      });
      grid.appendChild(inp);
      focusEl = inp;
    }

    if (S.phase !== "done") updateInstruction();
    choiceButtons.hidden = S.phase !== "choice";

    if (focusEl) {
      const f = focusEl;
      setTimeout(function () { f.focus(); }, 0);
    }
  }

  // ---------------- entradas ----------------
  function onQuoInput() {
    const v = this.value.replace(/[^0-9]/g, "");
    this.value = v;
    if (v === "") {
      this.classList.remove("certo", "errado");
      return;
    }
    const n = Number(v);
    if (n === S.expectedQuotient) {
      this.classList.remove("errado");
      this.classList.add("certo");
      this.disabled = true;
      submitQuotient(n);
    } else {
      this.classList.remove("certo");
      this.classList.add("errado");
      setFeedback("Quase! Esse número não é o certo. Tente outro. 🤔", "nok");
    }
  }

  function onSubInput() {
    const v = this.value.replace(/[^0-9]/g, "");
    this.value = v;
    if (v === "") {
      this.classList.remove("errado");
      return;
    }
    const n = Number(v);
    if (n === S.activeSub.expected) {
      this.classList.remove("errado");
      this.disabled = true;
      submitSubtraction(n);
    } else {
      const expLen = String(S.activeSub.expected).length;
      if (v.length >= expLen) {
        this.classList.add("errado");
        setFeedback("Hmm, a subtração não deu certo. Confira de novo. 🧐", "nok");
      } else {
        this.classList.remove("errado");
      }
    }
  }

  // ---------------- feedback / tabuada ----------------
  function setFeedback(html, cls) {
    feedbackEl.innerHTML = html;
    feedbackEl.className = "feedback " + (cls || "");
  }

  function buildTabuada() {
    let html = `<h3>Tabuada do ${S.divisor}</h3>`;
    for (let i = 1; i <= 10; i++) {
      html += `<div class="tabuada-linha"><span>${S.divisor} × ${i}</span><span>= ${S.divisor * i}</span></div>`;
    }
    tabuadaEl.innerHTML = html;
  }

  // ---------------- setup ----------------
  function showSetupError(msg) {
    setupError.textContent = msg;
    setupError.hidden = false;
  }

  function handleStart() {
    setupError.hidden = true;
    const dv = inDividend.value.trim();
    const ds = inDivisor.value.trim();
    if (dv === "" || ds === "") return showSetupError("Preencha o dividendo e o divisor.");
    if (!/^\d+$/.test(dv) || !/^\d+$/.test(ds)) return showSetupError("Use apenas números inteiros positivos.");
    const dividend = parseInt(dv, 10);
    const divisor = parseInt(ds, 10);
    if (divisor === 0) return showSetupError("Não dá para dividir por zero! 🙃");
    if (divisor > 9999 || dividend > 99999999) return showSetupError("Vamos usar números menores para caber na tela. 😉");

    setupEl.hidden = true;
    gameEl.hidden = false;
    tabuadaEl.hidden = true;
    startDivision(dividend, divisor);
    buildTabuada();
  }

  function reset() {
    gameEl.hidden = true;
    setupEl.hidden = false;
    setFeedback("", "");
    instructionEl.textContent = "";
    grid.innerHTML = "";
    choiceButtons.hidden = true;
    tabuadaEl.hidden = true;
    S = null;
    inDividend.focus();
  }

  // ---------------- confete ----------------
  const canvas = $("confetti");
  const ctx = canvas.getContext("2d");
  let particles = [];
  let raf = null;

  function resizeCanvas() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  }
  window.addEventListener("resize", resizeCanvas);
  resizeCanvas();

  function fireConfetti(big) {
    const colors = ["#ef4444", "#f59e0b", "#22c55e", "#3b82f6", "#8b5cf6", "#ec4899", "#14b8a6"];
    const count = big ? 240 : 150;
    for (let i = 0; i < count; i++) {
      particles.push({
        x: Math.random() * canvas.width,
        y: -20 - Math.random() * canvas.height * 0.6,
        r: 6 + Math.random() * 9,
        c: colors[(Math.random() * colors.length) | 0],
        vx: -1.5 + Math.random() * 3,
        vy: 1 + Math.random() * 2.5,
        rot: Math.random() * Math.PI,
        vr: -0.18 + Math.random() * 0.36,
        shape: Math.random() < 0.5 ? "rect" : "circle",
        seed: Math.random() * 100,
        life: 0,
      });
    }
    if (!raf) raf = requestAnimationFrame(stepConfetti);
  }

  function stepConfetti() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const p of particles) {
      p.x += p.vx + Math.sin((p.life + p.seed) / 16) * 0.7; // flutua
      p.y += p.vy;
      p.vy += 0.035;
      p.vx *= 0.99;
      p.rot += p.vr;
      p.life++;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.c;
      if (p.shape === "rect") ctx.fillRect(-p.r / 2, -p.r / 2, p.r, p.r * 0.6);
      else {
        ctx.beginPath();
        ctx.arc(0, 0, p.r / 2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    particles = particles.filter((p) => p.y < canvas.height + 40 && p.life < 700);
    if (particles.length > 0) {
      raf = requestAnimationFrame(stepConfetti);
    } else {
      raf = null;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  }

  // ---------------- eventos ----------------
  $("btn-start").addEventListener("click", handleStart);
  inDividend.addEventListener("keydown", (e) => { if (e.key === "Enter") handleStart(); });
  inDivisor.addEventListener("keydown", (e) => { if (e.key === "Enter") handleStart(); });
  $("btn-reset").addEventListener("click", reset);
  $("btn-continue").addEventListener("click", continueDecimals);
  $("btn-stop").addEventListener("click", stopWithRemainder);
  $("btn-tabuada").addEventListener("click", () => { tabuadaEl.hidden = !tabuadaEl.hidden; });
  document.querySelectorAll(".chip").forEach((ch) => {
    ch.addEventListener("click", () => {
      inDividend.value = ch.dataset.d;
      inDivisor.value = ch.dataset.v;
      handleStart();
    });
  });
})();
