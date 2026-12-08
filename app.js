document.documentElement.classList.add("js");

const $ = (selector, scope = document) => scope.querySelector(selector);
const $$ = (selector, scope = document) => [...scope.querySelectorAll(selector)];

const motionMedia = window.matchMedia("(prefers-reduced-motion: reduce)");
let reducedMotion = motionMedia.matches;

try {
  const storedMotion = localStorage.getItem("hanzi-reduced-motion");
  if (storedMotion !== null) reducedMotion = storedMotion === "true";
} catch (_) {
  // Local storage may be unavailable in privacy modes; system preference still works.
}

function applyMotionPreference() {
  document.documentElement.dataset.reducedMotion = String(reducedMotion);
  const toggle = $("#motionToggle");
  if (!toggle) return;
  toggle.setAttribute("aria-pressed", String(reducedMotion));
  toggle.textContent = reducedMotion ? "恢复动态" : "减少动态";
}

applyMotionPreference();

$("#motionToggle")?.addEventListener("click", () => {
  reducedMotion = !reducedMotion;
  applyMotionPreference();
  try {
    localStorage.setItem("hanzi-reduced-motion", String(reducedMotion));
  } catch (_) {
    // Preference remains active for the current visit.
  }
});

const glyphField = $("#glyphField");
if (glyphField) {
  const fieldGlyphs = ["字", "光", "电", "印", "版", "汉", "码", "点", "阵", "文", "数", "书"];
  const positions = [
    [5, 18, 0], [18, 73, 1.4], [29, 12, 2.2], [42, 83, 0.8],
    [55, 28, 3.4], [67, 68, 1.8], [76, 9, 2.8], [86, 46, 0.2],
    [92, 80, 4], [34, 54, 3.1], [62, 91, 1.2], [13, 42, 4.5]
  ];
  fieldGlyphs.forEach((glyph, index) => {
    const span = document.createElement("span");
    span.textContent = glyph;
    span.style.left = `${positions[index][0]}%`;
    span.style.top = `${positions[index][1]}%`;
    span.style.animationDelay = `${positions[index][2]}s`;
    span.style.animationDuration = `${9 + (index % 5)}s`;
    glyphField.appendChild(span);
  });
}

let scrollTicking = false;
function updateReadingProgress() {
  const scrollable = document.documentElement.scrollHeight - window.innerHeight;
  const ratio = scrollable > 0 ? window.scrollY / scrollable : 0;
  const progress = $("#readingProgress");
  if (progress) progress.style.width = `${Math.min(100, Math.max(0, ratio * 100))}%`;
  scrollTicking = false;
}

window.addEventListener("scroll", () => {
  if (!scrollTicking) {
    window.requestAnimationFrame(updateReadingProgress);
    scrollTicking = true;
  }
}, { passive: true });
updateReadingProgress();

const revealItems = $$(".reveal");
if (reducedMotion || !("IntersectionObserver" in window)) {
  revealItems.forEach((item) => item.classList.add("visible"));
} else {
  const revealObserver = new IntersectionObserver((entries, observer) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add("visible");
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.12, rootMargin: "0px 0px -8%" });
  revealItems.forEach((item) => revealObserver.observe(item));
}

const navLinks = $$(".chapter-nav a");
const navSections = navLinks.map((link) => $(link.getAttribute("href"))).filter(Boolean);
if ("IntersectionObserver" in window) {
  const navObserver = new IntersectionObserver((entries) => {
    const visible = entries
      .filter((entry) => entry.isIntersecting)
      .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
    if (!visible) return;
    navLinks.forEach((link) => {
      const active = link.getAttribute("href") === `#${visible.target.id}`;
      link.classList.toggle("active", active);
      if (active) link.setAttribute("aria-current", "location");
      else link.removeAttribute("aria-current");
    });
  }, { rootMargin: "-28% 0px -58%", threshold: [0.05, 0.25, 0.5] });
  navSections.forEach((section) => navObserver.observe(section));
}

const seedForm = $("#seedForm");
const seedInput = $("#seedInput");
const headlineInput = $("#headlineInput");
const heroGlyph = $("#heroGlyph");
const heroMachine = $(".hero-machine");

function firstGlyph(text, fallback = "汉") {
  return Array.from(text.trim())[0] || fallback;
}

function syncHeadline(text) {
  const clean = text.trim() || "让汉字走向光与电";
  if (headlineInput) headlineInput.value = clean;
  updateNewspaper(clean);
}

seedForm?.addEventListener("submit", (event) => {
  event.preventDefault();
  const phrase = seedInput.value.trim() || "让汉字走向光与电";
  seedInput.value = phrase;
  heroGlyph.textContent = firstGlyph(phrase);
  syncHeadline(phrase);
  heroMachine?.classList.remove("processing");
  void heroMachine?.offsetWidth;
  heroMachine?.classList.add("processing");

  const submitButton = $("button[type='submit']", seedForm);
  const original = submitButton.textContent;
  submitButton.textContent = "字形已进入机器";
  window.setTimeout(() => {
    submitButton.textContent = original;
    if (!reducedMotion) $("#lead")?.scrollIntoView({ behavior: "smooth" });
  }, reducedMotion ? 150 : 900);
});

// Lead type picking experience
const typeCase = $("#typeCase");
const composingStick = $("#composingStick");
const leadStatus = $("#leadStatus");
const pickTarget = Array.from("汉字光电");
const distractors = Array.from("天地人山水风火土金木书报刊文科技术学北大研究印刷排版信号计算机器时代文化传播纸墨铅照系统程序数据新闻知识语言社会未来创造连接");
let foundCount = 0;
let autoPickTimer = null;

function shuffle(array) {
  const clone = [...array];
  for (let i = clone.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [clone[i], clone[j]] = [clone[j], clone[i]];
  }
  return clone;
}

function stopAutoPick() {
  if (autoPickTimer) {
    window.clearTimeout(autoPickTimer);
    autoPickTimer = null;
  }
}

function setLeadStatus(message) {
  if (leadStatus) leadStatus.textContent = message;
}

function chooseType(button, isAutomatic = false) {
  if (!button || button.disabled || foundCount >= pickTarget.length) return;
  const glyph = button.dataset.glyph;
  const expected = pickTarget[foundCount];

  if (glyph === expected) {
    button.disabled = true;
    button.classList.add("correct");
    button.setAttribute("aria-pressed", "true");
    const placed = document.createElement("span");
    placed.textContent = glyph;
    composingStick.appendChild(placed);
    foundCount += 1;
    if (foundCount === pickTarget.length) {
      setLeadStatus("完成。四枚铅字已进入排字框；在电子排版界面中，这几个字可以连续录入。");
      $("#autoPick").disabled = true;
      stopAutoPick();
    } else {
      setLeadStatus(`找到“${glyph}”。接下来找“${pickTarget[foundCount]}”。`);
    }
  } else if (!isAutomatic) {
    button.classList.remove("wrong");
    void button.offsetWidth;
    button.classList.add("wrong");
    setLeadStatus(`这枚是“${glyph}”，下一枚需要“${expected}”。`);
  }
}

function renderTypeCase() {
  stopAutoPick();
  foundCount = 0;
  composingStick.innerHTML = "";
  const uniqueDistractors = [...new Set(distractors.filter((glyph) => !pickTarget.includes(glyph)))];
  const glyphs = shuffle([...uniqueDistractors.slice(0, 44), ...pickTarget]);
  typeCase.innerHTML = "";
  glyphs.forEach((glyph) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "type-piece";
    button.textContent = glyph;
    button.dataset.glyph = glyph;
    button.setAttribute("aria-label", `铅字 ${glyph}`);
    button.setAttribute("aria-pressed", "false");
    button.addEventListener("click", () => chooseType(button));
    typeCase.appendChild(button);
  });
  $("#autoPick").disabled = false;
  setLeadStatus("请先找“汉”。");
}

$("#shuffleType")?.addEventListener("click", renderTypeCase);
$("#autoPick")?.addEventListener("click", () => {
  stopAutoPick();
  const advance = () => {
    if (foundCount >= pickTarget.length) return;
    const expected = pickTarget[foundCount];
    const button = $$(`.type-piece`, typeCase).find((item) => item.dataset.glyph === expected && !item.disabled);
    chooseType(button, true);
    if (foundCount < pickTarget.length) {
      autoPickTimer = window.setTimeout(advance, reducedMotion ? 40 : 520);
    }
  };
  advance();
});

if (typeCase) renderTypeCase();

// Technology route choice
const routeContent = {
  optical: {
    title: "光学机械式：更稳妥，也更受字模规模限制",
    text: "这是当时已经存在的第二代路线，依靠字模盘和机械寻字。对于字数庞大、字体字号繁多的中文，继续扩展会面临复杂的机械结构与字模管理问题。",
    verdict: "你的选择偏向沿用已有方案。"
  },
  crt: {
    title: "阴极射线管式：电子化向前一步",
    text: "第三代路线使用阴极射线管扫描输出，在欧美已有发展。王选判断，如果从这一代起步，系统完成时可能已经落后于新的输出技术。",
    verdict: "你的选择降低了跨越难度，但可能追赶的是上一代。"
  },
  laser: {
    title: "激光照排：越过两代，直接进入第四代",
    text: "王选选择数字存储字形并用激光高精度输出。当时这条路线尚未形成成熟的中文商品系统，意味着更高风险，也把“海量字形怎样存储和高速复原”推到了问题中心。",
    verdict: "这正是北大团队最终选择的路线。"
  }
};

const routeResult = $("#routeResult");
$$('.route-card').forEach((button) => {
  button.addEventListener("click", () => {
    $$('.route-card').forEach((item) => item.setAttribute("aria-pressed", String(item === button)));
    const result = routeContent[button.dataset.route];
    routeResult.innerHTML = `<h3>${result.title}</h3><p>${result.text}</p><span class="route-verdict">${result.verdict}</span>`;
  });
});

// Glyph bitmap laboratory
const glyphInput = $("#glyphInput");
const resolutionRange = $("#resolutionRange");
const glyphCanvas = $("#glyphCanvas");
let glyphMode = "bitmap";

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KiB`;
  return `${(bytes / 1024 / 1024).toFixed(2)} MiB`;
}

function buildGlyphMatrix(glyph, size) {
  const sampleSize = 256;
  const source = document.createElement("canvas");
  source.width = sampleSize;
  source.height = sampleSize;
  const context = source.getContext("2d", { willReadFrequently: true });
  context.clearRect(0, 0, sampleSize, sampleSize);
  context.fillStyle = "#fff";
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.font = `900 208px "Songti SC", "SimSun", "Noto Serif CJK SC", serif`;
  context.fillText(glyph, sampleSize / 2, sampleSize / 2 + 7);
  const pixels = context.getImageData(0, 0, sampleSize, sampleSize).data;
  const matrix = [];
  for (let row = 0; row < size; row += 1) {
    const line = [];
    const y0 = Math.floor((row / size) * sampleSize);
    const y1 = Math.max(y0 + 1, Math.floor(((row + 1) / size) * sampleSize));
    for (let column = 0; column < size; column += 1) {
      const x0 = Math.floor((column / size) * sampleSize);
      const x1 = Math.max(x0 + 1, Math.floor(((column + 1) / size) * sampleSize));
      let alpha = 0;
      let samples = 0;
      const stepX = Math.max(1, Math.floor((x1 - x0) / 3));
      const stepY = Math.max(1, Math.floor((y1 - y0) / 3));
      for (let y = y0; y < y1; y += stepY) {
        for (let x = x0; x < x1; x += stepX) {
          alpha += pixels[(y * sampleSize + x) * 4 + 3];
          samples += 1;
        }
      }
      line.push(alpha / Math.max(samples, 1) > 42);
    }
    matrix.push(line);
  }
  return matrix;
}

function buildOutline(matrix) {
  const size = matrix.length;
  return matrix.map((row, y) => row.map((filled, x) => {
    if (!filled) return false;
    const neighbors = [[0, -1], [1, 0], [0, 1], [-1, 0]];
    return neighbors.some(([dx, dy]) => {
      const nx = x + dx;
      const ny = y + dy;
      return nx < 0 || ny < 0 || nx >= size || ny >= size || !matrix[ny][nx];
    });
  }));
}

function drawGlyphGrid(matrix, outline) {
  if (!glyphCanvas) return;
  const logicalSize = 320;
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  glyphCanvas.width = logicalSize * ratio;
  glyphCanvas.height = logicalSize * ratio;
  glyphCanvas.style.width = "100%";
  glyphCanvas.style.height = "auto";
  const context = glyphCanvas.getContext("2d");
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  context.clearRect(0, 0, logicalSize, logicalSize);
  context.fillStyle = "#07111a";
  context.fillRect(0, 0, logicalSize, logicalSize);
  const size = matrix.length;
  const cell = logicalSize / size;
  const active = glyphMode === "outline" ? outline : matrix;

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      if (active[y][x]) {
        context.fillStyle = glyphMode === "outline" ? "#f04b3f" : "#32c8ff";
        context.fillRect(x * cell + 0.6, y * cell + 0.6, Math.max(1, cell - 1.2), Math.max(1, cell - 1.2));
      }
    }
  }

  context.strokeStyle = "rgba(255,255,255,0.075)";
  context.lineWidth = 0.5;
  for (let index = 0; index <= size; index += 1) {
    const position = index * cell;
    context.beginPath();
    context.moveTo(position, 0);
    context.lineTo(position, logicalSize);
    context.stroke();
    context.beginPath();
    context.moveTo(0, position);
    context.lineTo(logicalSize, position);
    context.stroke();
  }
}

function renderGlyphLab() {
  if (!glyphInput || !resolutionRange || !glyphCanvas) return;
  const glyph = firstGlyph(glyphInput.value, "汉");
  glyphInput.value = glyph;
  const size = Number(resolutionRange.value);
  const matrix = buildGlyphMatrix(glyph, size);
  const outline = buildOutline(matrix);
  drawGlyphGrid(matrix, outline);
  const outlineCount = outline.flat().filter(Boolean).length;
  const bytes = Math.ceil((size * size) / 8);

  $("#resolutionValue").textContent = `${size} × ${size}`;
  $("#singleGlyphBytes").textContent = formatBytes(bytes);
  $("#librarySize").textContent = formatBytes(bytes * 7000);
  $("#outlinePoints").textContent = `${outlineCount} 个`;
  $("#canvasModeLabel").textContent = glyphMode === "outline" ? "轮廓示意" : "完整点阵";
  $("#restoredGlyph").textContent = glyph;
  glyphCanvas.setAttribute("aria-label", `${glyph}字的${size}乘${size}${glyphMode === "outline" ? "轮廓" : "完整点阵"}示意`);
}

glyphInput?.addEventListener("input", renderGlyphLab);
resolutionRange?.addEventListener("input", renderGlyphLab);
$$('.mode-button').forEach((button) => {
  button.addEventListener("click", () => {
    glyphMode = button.dataset.mode;
    $$('.mode-button').forEach((item) => {
      const active = item === button;
      item.classList.toggle("active", active);
      item.setAttribute("aria-pressed", String(active));
    });
    renderGlyphLab();
  });
});

renderGlyphLab();

let resizeTimer;
window.addEventListener("resize", () => {
  window.clearTimeout(resizeTimer);
  resizeTimer = window.setTimeout(renderGlyphLab, 120);
});

// Historical timeline
const timelineData = [
  {
    year: "1974",
    mark: "启",
    heading: "国家启动“748工程”",
    text: "1974年8月，汉字信息处理系统工程获批，下设汉字情报检索、汉字精密照排和汉字通信三个子项目。",
    source: "来源：北京大学王选计算机研究所《发展历程》"
  },
  {
    year: "1976",
    mark: "试",
    heading: "北大正式承担精密照排研制任务",
    text: "王选、陈堃銶与同事、学生完成字形压缩信息还原成点阵的模拟实验。1976年9月，北京大学正式获得系统总体设计与研制任务。",
    source: "来源：北京大学档案馆；北京大学王选计算机研究所"
  },
  {
    year: "1979",
    mark: "报",
    heading: "第一张报纸样张输出",
    text: "7月27日，原理性样机输出第一张报纸样张《汉字信息处理》。这是主体工程研制的重要突破，但还不是报社的日常生产系统。",
    source: "来源：北京大学王选计算机研究所《科研成果》"
  },
  {
    year: "1980",
    mark: "书",
    heading: "第一本样书《伍豪之剑》诞生",
    text: "9月15日，课题组用激光照排系统排出第一本样书，证明系统能够面对比单页样报更完整的出版任务。",
    source: "来源：北京大学新闻网《王选院士的光辉一生》"
  },
  {
    year: "1985",
    mark: "验",
    heading: "华光Ⅱ型跨过实用化门槛",
    text: "1985年5月，华光Ⅱ型通过国家经委主持的国家级鉴定；随后，新华社激光照排中间试验工程通过国家验收，系统由原理性样机走向实用。",
    source: "来源：北京大学王选计算机研究所相关史料"
  },
  {
    year: "1987",
    mark: "用",
    heading: "《经济日报》全面采用华光Ⅲ型",
    text: "5月22日，《经济日报》四个版面全部用华光Ⅲ型出版，成为全国首家全面采用国产激光照排、告别铅排的报社。",
    source: "来源：北京大学档案馆；北京大学王选计算机研究所"
  },
  {
    year: "1989",
    mark: "广",
    heading: "华光Ⅳ型开始大规模推广",
    text: "系统从少数用户走向行业。北大官方资料记载，截至1993年，国产电子出版系统已被国内99%的报社和90%以上的黑白书刊出版社、印刷厂采用。",
    source: "来源：北京大学王选计算机研究所《科研成果》"
  }
];

const timelineYears = $("#timelineYears");
const timelineRange = $("#timelineRange");

function renderTimeline(index, focusTab = false) {
  const bounded = Math.max(0, Math.min(timelineData.length - 1, Number(index)));
  const item = timelineData[bounded];
  $("#timelineYear").textContent = item.year;
  $("#timelineHeading").textContent = item.heading;
  $("#timelineText").textContent = item.text;
  $("#timelineSource").textContent = item.source;
  const artifact = $("#timelineArtifact");
  artifact.dataset.year = item.year;
  artifact.dataset.mark = item.mark;
  timelineRange.value = String(bounded);
  $$("button", timelineYears).forEach((button, buttonIndex) => {
    const active = buttonIndex === bounded;
    button.setAttribute("aria-selected", String(active));
    button.tabIndex = active ? 0 : -1;
    if (active) $("#timelineStory").setAttribute("aria-labelledby", button.id);
    if (active && focusTab) button.focus();
  });
}

if (timelineYears) {
  timelineData.forEach((item, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.role = "tab";
    button.id = `timeline-tab-${index}`;
    button.textContent = item.year;
    button.setAttribute("aria-label", `${item.year}年：${item.heading}`);
    button.setAttribute("aria-controls", "timelineStory");
    button.addEventListener("click", () => renderTimeline(index));
    button.addEventListener("keydown", (event) => {
      if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
      event.preventDefault();
      let next = index;
      if (event.key === "ArrowLeft") next = Math.max(0, index - 1);
      if (event.key === "ArrowRight") next = Math.min(timelineData.length - 1, index + 1);
      if (event.key === "Home") next = 0;
      if (event.key === "End") next = timelineData.length - 1;
      renderTimeline(next, true);
    });
    timelineYears.appendChild(button);
  });
  timelineRange.addEventListener("input", () => renderTimeline(timelineRange.value));
  renderTimeline(0);
}

// Newspaper maker and local export
const newspaperPreview = $("#newspaperPreview");
const previewHeadline = $("#previewHeadline");
const previewGlyph = $("#previewGlyph");
let printMode = "laser";

function updateNewspaper(value = headlineInput?.value || "") {
  const clean = value.trim() || "让汉字走向光与电";
  if (previewHeadline) previewHeadline.textContent = clean;
  if (previewGlyph) previewGlyph.textContent = firstGlyph(clean, "光");
}

headlineInput?.addEventListener("input", () => updateNewspaper());

$$('[data-print]').forEach((button) => {
  if (!button.matches("button")) return;
  button.addEventListener("click", () => {
    printMode = button.dataset.print;
    newspaperPreview.dataset.print = printMode;
    $$('.print-modes button').forEach((item) => {
      const active = item === button;
      item.classList.toggle("active", active);
      item.setAttribute("aria-pressed", String(active));
    });
  });
});

function drawWrappedText(context, text, x, y, maxWidth, lineHeight, maxLines = 3) {
  const glyphs = Array.from(text);
  const lines = [];
  let line = "";
  glyphs.forEach((glyph) => {
    const test = line + glyph;
    if (context.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = glyph;
    } else {
      line = test;
    }
  });
  if (line) lines.push(line);
  lines.slice(0, maxLines).forEach((content, index) => {
    context.fillText(content, x, y + index * lineHeight);
  });
  return y + Math.min(lines.length, maxLines) * lineHeight;
}

function downloadPoster() {
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 1350;
  const context = canvas.getContext("2d");
  const headline = headlineInput.value.trim() || "让汉字走向光与电";
  const paperColor = printMode === "lead" ? "#e9dfca" : "#f6f2e8";

  context.fillStyle = paperColor;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.strokeStyle = "#10151c";
  context.lineWidth = 8;
  context.strokeRect(54, 54, 972, 1242);
  context.lineWidth = 2;
  context.strokeRect(72, 72, 936, 1206);

  context.fillStyle = "#10151c";
  context.font = "700 26px system-ui, sans-serif";
  context.textAlign = "left";
  context.fillText("光电纪念版", 92, 128);
  context.textAlign = "right";
  context.fillText("1979 — 今天", 988, 128);
  context.textAlign = "center";
  context.font = "900 62px 'Songti SC', 'SimSun', serif";
  context.fillText("汉字信息处理", 540, 150);
  context.beginPath();
  context.moveTo(92, 180);
  context.lineTo(988, 180);
  context.stroke();

  context.fillStyle = "#a5221c";
  context.font = "800 28px system-ui, sans-serif";
  context.fillText("当文字进入计算机，我们重新看见创造它的人", 540, 235);

  context.fillStyle = "#10151c";
  context.font = `${printMode === "pixel" ? "800 102px 'Courier New', monospace" : "900 110px 'Songti SC', 'SimSun', serif"}`;
  const titleBottom = drawWrappedText(context, headline, 540, 380, 850, 126, 3);

  context.lineWidth = 5;
  context.beginPath();
  context.moveTo(92, titleBottom + 12);
  context.lineTo(988, titleBottom + 12);
  context.stroke();

  const boxTop = Math.max(670, titleBottom + 60);
  context.fillStyle = "#12498a";
  context.fillRect(92, boxTop, 270, 270);
  context.fillStyle = "#ffffff";
  context.font = "900 180px 'Songti SC', 'SimSun', serif";
  context.fillText(firstGlyph(headline, "光"), 227, boxTop + 205);

  context.fillStyle = "#10151c";
  context.textAlign = "left";
  context.font = "400 31px 'Songti SC', 'SimSun', serif";
  drawWrappedText(context, "从铅字架上的一枚字模，到计算机中的压缩字形，再到激光输出的一页报纸，这场跨越是多年判断、试验与协作的结果。", 400, boxTop + 30, 560, 52, 6);

  context.strokeStyle = "#10151c";
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(92, 1120);
  context.lineTo(988, 1120);
  context.stroke();
  context.textAlign = "center";
  context.fillStyle = "#303947";
  context.font = "500 25px system-ui, sans-serif";
  context.fillText("视觉致敬，并非历史样张复原", 540, 1180);
  context.fillText("史实依据：北京大学王选计算机研究所、北京大学档案馆", 540, 1225);

  canvas.toBlob((blob) => {
    if (!blob) return;
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "一字之重-光电纪念版.png";
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(link.href), 500);
  }, "image/png");
}

$("#downloadPoster")?.addEventListener("click", downloadPoster);
updateNewspaper();
