const pptxgen = require("pptxgenjs");
const fs = require("fs");
const path = require("path");

const pptx = new pptxgen();

// ========== CONFIG ==========
// LAYOUT_4x3 = 10 x 7.5 inch — элементтер астыңғы жолақ пен слайд нөмірін де қоса толық көрінеді.
pptx.layout = "LAYOUT_4x3";
pptx.author = "Қалиақпар Нартау";
pptx.title = "Дипломдық жұмыс қорғау";

const COLORS = {
  primary: "1B3A5C",    // dark navy
  accent: "2E86DE",     // bright blue
  light: "EBF5FB",      // very light blue
  white: "FFFFFF",
  dark: "1C1C1C",
  gray: "5D6D7E",
  green: "27AE60",
  red: "E74C3C",
  orange: "F39C12",
  lightGray: "F4F6F7",
};

function imgPath(rel) {
  const p = path.resolve(__dirname, "..", rel);
  if (fs.existsSync(p)) return p;
  const p2 = path.resolve(__dirname, rel);
  if (fs.existsSync(p2)) return p2;
  return null;
}

// ========== SLIDE MASTER ==========
pptx.defineSlideMaster({
  title: "MAIN",
  background: { color: COLORS.white },
  objects: [
    // top accent bar
    { rect: { x: 0, y: 0, w: "100%", h: 0.08, fill: { color: COLORS.primary } } },
    // bottom bar
    { rect: { x: 0, y: 7.2, w: "100%", h: 0.3, fill: { color: COLORS.primary } } },
    // footer text
    { text: { text: "Қалиақпар Нартау | 6B06104 | Дипломдық жұмыс, 2025", options: { x: 0.3, y: 7.2, w: 7, h: 0.3, fontSize: 9, color: COLORS.white, fontFace: "Arial", valign: "middle" } } },
  ],
  slideNumber: { x: 9.3, y: 7.2, w: 0.5, h: 0.3, fontSize: 10, color: COLORS.white, fontFace: "Arial", bold: true, align: "right", valign: "middle" },
});

// ========== SLIDE 1: TITLE ==========
{
  const slide = pptx.addSlide();
  // Full navy background
  slide.background = { color: COLORS.primary };

  // University name
  slide.addText("Л.Н. Гумилев атындағы Еуразия ұлттық университеті", {
    x: 0.5, y: 0.3, w: 9, h: 0.4,
    fontSize: 14, color: COLORS.white, fontFace: "Arial", align: "center", bold: false,
  });
  slide.addText("Ақпараттық технологиялар факультеті", {
    x: 0.5, y: 0.65, w: 9, h: 0.3,
    fontSize: 12, color: "85C1E9", fontFace: "Arial", align: "center",
  });

  // Decorative line
  slide.addShape(pptx.ShapeType.rect, { x: 2.5, y: 1.2, w: 5, h: 0.02, fill: { color: COLORS.accent } });

  // Title
  slide.addText("Студенттердің жеке үлесін бағалау үшін\nжасанды интеллект негізінде академиялық\nадалдықты тексеру және талдау\nплатформасын әзірлеу", {
    x: 0.5, y: 1.6, w: 9, h: 2.4,
    fontSize: 22, color: COLORS.white, fontFace: "Arial", align: "center", bold: true, lineSpacingMultiple: 1.2,
  });

  // Separator
  slide.addShape(pptx.ShapeType.rect, { x: 3, y: 4.2, w: 4, h: 0.02, fill: { color: COLORS.accent } });

  // Author info
  slide.addText("Орындаған: Қалиақпар Нартау\nТобы: 6B06104\nМамандығы: Ақпараттық технологиялар", {
    x: 0.5, y: 4.5, w: 9, h: 1.2,
    fontSize: 14, color: "D6EAF8", fontFace: "Arial", align: "center", lineSpacingMultiple: 1.4,
  });

  slide.addText("Ғылыми жетекші: ____________________", {
    x: 0.5, y: 5.8, w: 9, h: 0.4,
    fontSize: 13, color: "85C1E9", fontFace: "Arial", align: "center",
  });

  slide.addText("Астана, 2025", {
    x: 0.5, y: 6.7, w: 9, h: 0.4,
    fontSize: 14, color: COLORS.white, fontFace: "Arial", align: "center",
  });
}

// ========== SLIDE 2: PROBLEM / RELEVANCE ==========
{
  const slide = pptx.addSlide({ masterName: "MAIN" });
  slide.addText("Тақырыптың өзектілігі", {
    x: 0.3, y: 0.2, w: 9, h: 0.6,
    fontSize: 24, color: COLORS.primary, fontFace: "Arial", bold: true,
  });

  const items = [
    ["ChatGPT, Gemini, Claude", "студенттердің 35%-дан астамы ЖИ-ны оқу жұмыстарында пайдаланады (Stanford, 2023)"],
    ["Дәстүрлі плагиат жүйелері", "Turnitin, Антиплагиат — ЖИ-мен жасалған түпнұсқа мәтінді анықтай алмайды"],
    ["Код генерация құралдары", "GitHub Copilot, Amazon CodeWhisperer — бағдарламалық кодты автоматты жазады"],
    ["ҚР ЖОО-ларында", "122 ЖОО-да 600 000+ студент, ЖИ анықтау құралдары жоқ"],
  ];

  items.forEach((item, i) => {
    const y = 1.1 + i * 1.4;
    // Icon circle
    slide.addShape(pptx.ShapeType.ellipse, {
      x: 0.4, y: y + 0.05, w: 0.5, h: 0.5,
      fill: { color: COLORS.accent },
    });
    slide.addText(`${i + 1}`, {
      x: 0.4, y: y + 0.05, w: 0.5, h: 0.5,
      fontSize: 16, color: COLORS.white, fontFace: "Arial", bold: true, align: "center", valign: "middle",
    });
    // Title
    slide.addText(item[0], {
      x: 1.1, y: y - 0.05, w: 8.4, h: 0.35,
      fontSize: 15, color: COLORS.primary, fontFace: "Arial", bold: true,
    });
    // Description
    slide.addText(item[1], {
      x: 1.1, y: y + 0.3, w: 8.4, h: 0.4,
      fontSize: 12, color: COLORS.gray, fontFace: "Arial",
    });
  });
}

// ========== SLIDE 3: GOAL & TASKS ==========
{
  const slide = pptx.addSlide({ masterName: "MAIN" });
  slide.addText("Мақсат пен міндеттер", {
    x: 0.3, y: 0.2, w: 9, h: 0.6,
    fontSize: 24, color: COLORS.primary, fontFace: "Arial", bold: true,
  });

  // Goal box
  slide.addShape(pptx.ShapeType.roundRect, {
    x: 0.3, y: 0.9, w: 9.4, h: 1.0,
    fill: { color: COLORS.light }, rectRadius: 0.1,
  });
  slide.addText("Мақсат: Студенттік жұмыстарды (эссе мен код) ЖИ көмегімен тексеру процесін автоматтандыратын, академиялық адалдықты талдауды қамтамасыз ететін веб-платформа әзірлеу", {
    x: 0.5, y: 0.95, w: 9, h: 0.9,
    fontSize: 13, color: COLORS.primary, fontFace: "Arial", bold: true, lineSpacingMultiple: 1.3,
  });

  const tasks = [
    "ЖИ анықтау әдістері мен құралдарына талдау жүргізу",
    "Платформа архитектурасын жобалау (Spring Boot + PostgreSQL)",
    "DistilBERT (эссе) және TF-IDF+LogReg (код) модельдерін оқыту",
    "ONNX Runtime арқылы модельдерді Java-ға интеграциялау",
    "Көп рөлді веб-қосымшаны әзірлеу және тестілеу",
  ];

  slide.addText("Міндеттер:", {
    x: 0.4, y: 2.1, w: 4, h: 0.4,
    fontSize: 14, color: COLORS.primary, fontFace: "Arial", bold: true,
  });

  tasks.forEach((task, i) => {
    const y = 2.55 + i * 0.65;
    slide.addShape(pptx.ShapeType.rect, {
      x: 0.5, y, w: 0.08, h: 0.35,
      fill: { color: COLORS.accent },
    });
    slide.addText(`${i + 1}. ${task}`, {
      x: 0.75, y, w: 8.8, h: 0.45,
      fontSize: 13, color: COLORS.dark, fontFace: "Arial", lineSpacingMultiple: 1.1,
    });
  });
}

// ========== SLIDE 4: ARCHITECTURE ==========
{
  const slide = pptx.addSlide({ masterName: "MAIN" });
  slide.addText("Жүйе архитектурасы", {
    x: 0.3, y: 0.2, w: 9, h: 0.6,
    fontSize: 24, color: COLORS.primary, fontFace: "Arial", bold: true,
  });

  // Architecture diagram as boxes
  const boxes = [
    { label: "Пайдаланушы\n(Браузер)", x: 0.3, y: 1.2, w: 1.8, h: 0.9, color: "85C1E9" },
    { label: "Spring Boot\nMVC + Security", x: 2.6, y: 1.2, w: 2.2, h: 0.9, color: COLORS.accent },
    { label: "Thymeleaf\nBootstrap 5", x: 2.6, y: 2.5, w: 2.2, h: 0.8, color: "48C9B0" },
    { label: "PostgreSQL\n18", x: 5.3, y: 2.5, w: 1.8, h: 0.8, color: "F5B041" },
    { label: "ONNX Runtime\n1.18", x: 5.3, y: 1.2, w: 1.8, h: 0.9, color: "EB984E" },
    { label: "DistilBERT\n(эссе)", x: 7.6, y: 0.9, w: 2, h: 0.7, color: COLORS.green },
    { label: "TF-IDF+LogReg\n(код)", x: 7.6, y: 1.8, w: 2, h: 0.7, color: COLORS.green },
  ];

  boxes.forEach(b => {
    slide.addShape(pptx.ShapeType.roundRect, {
      x: b.x, y: b.y, w: b.w, h: b.h,
      fill: { color: b.color }, rectRadius: 0.08,
      shadow: { type: "outer", blur: 4, offset: 2, color: "999999", opacity: 0.3 },
    });
    slide.addText(b.label, {
      x: b.x, y: b.y, w: b.w, h: b.h,
      fontSize: 11, color: COLORS.white, fontFace: "Arial", bold: true, align: "center", valign: "middle",
    });
  });

  // Arrows (simple rectangles as connectors)
  slide.addShape(pptx.ShapeType.rect, { x: 2.1, y: 1.55, w: 0.5, h: 0.04, fill: { color: COLORS.gray } });
  slide.addShape(pptx.ShapeType.rect, { x: 4.8, y: 1.55, w: 0.5, h: 0.04, fill: { color: COLORS.gray } });
  slide.addShape(pptx.ShapeType.rect, { x: 7.1, y: 1.2, w: 0.5, h: 0.04, fill: { color: COLORS.gray } });
  slide.addShape(pptx.ShapeType.rect, { x: 7.1, y: 2.1, w: 0.5, h: 0.04, fill: { color: COLORS.gray } });

  // Tech stack table below
  const techRows = [
    [{ text: "Компонент", options: { bold: true, color: COLORS.white, fill: { color: COLORS.primary } } },
     { text: "Технология", options: { bold: true, color: COLORS.white, fill: { color: COLORS.primary } } },
     { text: "Нұсқасы", options: { bold: true, color: COLORS.white, fill: { color: COLORS.primary } } }],
    [{ text: "Backend" }, { text: "Spring Boot + Spring Security" }, { text: "4.0.3" }],
    [{ text: "Database" }, { text: "PostgreSQL + Hibernate ORM" }, { text: "18.3" }],
    [{ text: "ML инференс" }, { text: "ONNX Runtime + DJL Tokenizers" }, { text: "1.18.0" }],
    [{ text: "Frontend" }, { text: "Thymeleaf + Bootstrap 5" }, { text: "5.3" }],
    [{ text: "Эссе модель" }, { text: "DistilBERT fine-tuned (HC3)" }, { text: "PyTorch → ONNX" }],
    [{ text: "Код модель" }, { text: "TF-IDF + LogisticRegression" }, { text: "sklearn → ONNX" }],
  ];

  slide.addTable(techRows, {
    x: 0.3, y: 3.7, w: 9.4,
    fontSize: 10, fontFace: "Arial",
    border: { pt: 0.5, color: "CCCCCC" },
    colW: [2.0, 4.4, 3.0],
    rowH: [0.32, 0.28, 0.28, 0.28, 0.28, 0.28, 0.28],
    autoPage: false,
  });
}

// ========== SLIDE 5: ML ESSAY MODEL ==========
{
  const slide = pptx.addSlide({ masterName: "MAIN" });
  slide.addText("Эссе детекторы: DistilBERT", {
    x: 0.3, y: 0.2, w: 9, h: 0.6,
    fontSize: 24, color: COLORS.primary, fontFace: "Arial", bold: true,
  });

  // Left side: text info
  slide.addText([
    { text: "Модель: ", options: { bold: true, fontSize: 12 } },
    { text: "distilbert-base-uncased\n", options: { fontSize: 12 } },
    { text: "Деректер жиыны: ", options: { bold: true, fontSize: 12 } },
    { text: "HC3 (Human-ChatGPT Comparison)\n", options: { fontSize: 12 } },
    { text: "Домендер: ", options: { bold: true, fontSize: 12 } },
    { text: "finance, medicine, open_qa, wiki, reddit\n", options: { fontSize: 12 } },
    { text: "Оқыту: ", options: { bold: true, fontSize: 12 } },
    { text: "3 epoch, batch=16, lr=2e-5, max_len=256\n\n", options: { fontSize: 12 } },
    { text: "Пайплайн:\n", options: { bold: true, fontSize: 13 } },
    { text: "Мәтін → Tokenizer → DistilBERT → Softmax → [P(human), P(ai)]", options: { fontSize: 11, color: COLORS.accent } },
  ], { x: 0.3, y: 0.9, w: 4.5, h: 3.0, fontFace: "Arial", color: COLORS.dark, lineSpacingMultiple: 1.3, valign: "top" });

  // Right side: metrics
  const metricsBox = [
    ["Метрика", "Мәні"],
    ["Accuracy", "97.80%"],
    ["Precision", "95.90%"],
    ["Recall", "99.87%"],
    ["F1-score", "97.84%"],
    ["ROC-AUC", "99.90%"],
  ];

  slide.addTable(metricsBox, {
    x: 5.3, y: 0.9, w: 4.3,
    fontSize: 13, fontFace: "Arial",
    border: { pt: 0.5, color: "CCCCCC" },
    colW: [2.0, 2.3],
    rowH: [0.35, 0.35, 0.35, 0.35, 0.35, 0.35],
    autoPage: false,
  });

  // Confusion matrix image
  const cmEssay = imgPath("ml/eval/results/essay/confusion_matrix.png");
  if (cmEssay) {
    slide.addImage({ path: cmEssay, x: 0.3, y: 4.0, w: 4.5, h: 3.0 });
  }

  // ROC curve image
  const rocEssay = imgPath("ml/eval/results/essay/roc_curve.png");
  if (rocEssay) {
    slide.addImage({ path: rocEssay, x: 5.0, y: 4.0, w: 4.5, h: 3.0 });
  }
}

// ========== SLIDE 6: ML CODE MODEL ==========
{
  const slide = pptx.addSlide({ masterName: "MAIN" });
  slide.addText("Код детекторы: TF-IDF + LogisticRegression", {
    x: 0.3, y: 0.2, w: 9, h: 0.6,
    fontSize: 24, color: COLORS.primary, fontFace: "Arial", bold: true,
  });

  slide.addText([
    { text: "Модель: ", options: { bold: true, fontSize: 12 } },
    { text: "TF-IDF (char_wb n-grams 2-5) + LogReg\n", options: { fontSize: 12 } },
    { text: "Деректер жиыны: ", options: { bold: true, fontSize: 12 } },
    { text: "LTPhong/CSC15011 (500K+ Python код)\n", options: { fontSize: 12 } },
    { text: "ЖИ генераторлар: ", options: { bold: true, fontSize: 12 } },
    { text: "Qwen2.5-Coder модельдер сериясы\n", options: { fontSize: 12 } },
    { text: "Оқыту: ", options: { bold: true, fontSize: 12 } },
    { text: "C=1.0, max_iter=1000, balanced weights\n\n", options: { fontSize: 12 } },
    { text: "Пайплайн:\n", options: { bold: true, fontSize: 13 } },
    { text: "Код → TF-IDF Vectorizer → LogisticRegression → [P(human), P(ai)]", options: { fontSize: 11, color: COLORS.accent } },
  ], { x: 0.3, y: 0.9, w: 4.5, h: 3.0, fontFace: "Arial", color: COLORS.dark, lineSpacingMultiple: 1.3, valign: "top" });

  const metricsCode = [
    ["Метрика", "Мәні"],
    ["Accuracy", "87.07%"],
    ["Precision", "89.14%"],
    ["Recall", "85.18%"],
    ["F1-score", "87.15%"],
    ["ROC-AUC", "93.86%"],
  ];

  slide.addTable(metricsCode, {
    x: 5.3, y: 0.9, w: 4.3,
    fontSize: 13, fontFace: "Arial",
    border: { pt: 0.5, color: "CCCCCC" },
    colW: [2.0, 2.3],
    rowH: [0.35, 0.35, 0.35, 0.35, 0.35, 0.35],
    autoPage: false,
  });

  const cmCode = imgPath("ml/eval/results/code/confusion_matrix.png");
  if (cmCode) {
    slide.addImage({ path: cmCode, x: 0.3, y: 4.0, w: 4.5, h: 3.0 });
  }

  const rocCode = imgPath("ml/eval/results/code/roc_curve.png");
  if (rocCode) {
    slide.addImage({ path: rocCode, x: 5.0, y: 4.0, w: 4.5, h: 3.0 });
  }
}

// ========== SLIDE 7: ONNX INTEGRATION ==========
{
  const slide = pptx.addSlide({ masterName: "MAIN" });
  slide.addText("ONNX Runtime интеграциясы", {
    x: 0.3, y: 0.2, w: 9, h: 0.6,
    fontSize: 24, color: COLORS.primary, fontFace: "Arial", bold: true,
  });

  // Flow diagram
  const flow = [
    { label: "Python\n(оқыту)", x: 0.3, y: 1.2, w: 1.6, h: 1.0, color: "3498DB" },
    { label: "ONNX\nэкспорт", x: 2.4, y: 1.2, w: 1.6, h: 1.0, color: "E67E22" },
    { label: "Java\n(Spring Boot)", x: 4.5, y: 1.2, w: 1.8, h: 1.0, color: "27AE60" },
    { label: "ONNX Runtime\n(инференс)", x: 6.8, y: 1.2, w: 1.8, h: 1.0, color: "8E44AD" },
    { label: "Нәтиже\n(DetectionResult)", x: 9.1, y: 1.2, w: 0.5, h: 1.0, color: "E74C3C" },
  ];

  // Resize last box to be visible
  flow[4].w = 1.0;
  flow[4].x = 8.8;

  flow.forEach(b => {
    slide.addShape(pptx.ShapeType.roundRect, {
      x: b.x, y: b.y, w: b.w, h: b.h,
      fill: { color: b.color }, rectRadius: 0.08,
    });
    slide.addText(b.label, {
      x: b.x, y: b.y, w: b.w, h: b.h,
      fontSize: 10, color: COLORS.white, fontFace: "Arial", bold: true, align: "center", valign: "middle",
    });
  });

  // Arrows
  [2.0, 4.1, 6.35, 8.6].forEach(x => {
    slide.addText("→", {
      x, y: 1.4, w: 0.3, h: 0.5,
      fontSize: 24, color: COLORS.gray, fontFace: "Arial", align: "center", valign: "middle",
    });
  });

  // Benefits
  const benefits = [
    ["Бір процесс", "Python сервисі қажет емес — барлық инференс JVM ішінде"],
    ["Жылдам", "Эссе: ~450 мс, Код: ~200 мс (CPU)"],
    ["Портативті", "ONNX файлдары .jar-мен бірге жеткізіледі"],
    ["Кросс-платформалық", "Windows, Linux, macOS — бір код"],
  ];

  benefits.forEach((b, i) => {
    const y = 2.8 + i * 0.7;
    slide.addShape(pptx.ShapeType.rect, {
      x: 0.5, y, w: 0.08, h: 0.4,
      fill: { color: COLORS.green },
    });
    slide.addText(b[0], {
      x: 0.8, y: y - 0.03, w: 2.5, h: 0.3,
      fontSize: 13, color: COLORS.primary, fontFace: "Arial", bold: true,
    });
    slide.addText(b[1], {
      x: 0.8, y: y + 0.25, w: 8.5, h: 0.3,
      fontSize: 11, color: COLORS.gray, fontFace: "Arial",
    });
  });

  // Code snippet
  slide.addShape(pptx.ShapeType.roundRect, {
    x: 0.3, y: 5.5, w: 9.4, h: 1.6,
    fill: { color: "2C3E50" }, rectRadius: 0.08,
  });
  slide.addText([
    { text: "// EssayDetectorService.java\n", options: { color: "7DCEA0", fontSize: 9 } },
    { text: "OrtSession session = env.createSession(modelBytes, opts);\n", options: { color: "F8C471", fontSize: 9 } },
    { text: "Encoding enc = tokenizer.encode(text);\n", options: { color: "AED6F1", fontSize: 9 } },
    { text: "OrtSession.Result result = session.run(Map.of(\n", options: { color: "AED6F1", fontSize: 9 } },
    { text: '    "input_ids", tensor(enc.getIds()),\n', options: { color: "D7BDE2", fontSize: 9 } },
    { text: '    "attention_mask", tensor(enc.getAttentionMask())));\n', options: { color: "D7BDE2", fontSize: 9 } },
    { text: "double[] probs = softmax(result.get(0)); // [P(human), P(ai)]", options: { color: "F1948A", fontSize: 9 } },
  ], { x: 0.5, y: 5.6, w: 9, h: 1.5, fontFace: "Consolas", lineSpacingMultiple: 1.3, valign: "top" });
}

// ========== SLIDE 7a: WHY DistilBERT ==========
{
  const slide = pptx.addSlide({ masterName: "MAIN" });
  slide.addText("Эссе моделі: DistilBERT неліктен таңдалды", {
    x: 0.3, y: 0.2, w: 9, h: 0.6,
    fontSize: 22, color: COLORS.primary, fontFace: "Arial", bold: true,
  });
  slide.addText("Ықшам, жылдам, ONNX-пен үйлесімді — өндірістік серверде шешуші факторлар",
    { x: 0.3, y: 0.85, w: 9.4, h: 0.3, fontSize: 11, color: COLORS.gray, fontFace: "Arial", italic: true });

  const rows = [
    [
      { text: "Модель", options: { bold: true, color: COLORS.white, fill: { color: COLORS.primary }, align: "center" } },
      { text: "Параметр", options: { bold: true, color: COLORS.white, fill: { color: COLORS.primary }, align: "center" } },
      { text: "Өлшемі", options: { bold: true, color: COLORS.white, fill: { color: COLORS.primary }, align: "center" } },
      { text: "Inference (CPU)", options: { bold: true, color: COLORS.white, fill: { color: COLORS.primary }, align: "center" } },
      { text: "F1 (HC3)", options: { bold: true, color: COLORS.white, fill: { color: COLORS.primary }, align: "center" } },
    ],
    [
      { text: "DistilBERT", options: { bold: true, fill: { color: "D5F5E3" } } },
      { text: "66 млн", options: { align: "center" } },
      { text: "256 МБ", options: { align: "center" } },
      { text: "~340 мс", options: { align: "center", color: COLORS.green, bold: true } },
      { text: "0.986", options: { align: "center", color: COLORS.green, bold: true } },
    ],
    [
      { text: "BERT-base", options: {} },
      { text: "110 млн", options: { align: "center" } },
      { text: "440 МБ", options: { align: "center" } },
      { text: "~610 мс", options: { align: "center" } },
      { text: "0.988", options: { align: "center" } },
    ],
    [
      { text: "RoBERTa-base", options: {} },
      { text: "125 млн", options: { align: "center" } },
      { text: "499 МБ", options: { align: "center" } },
      { text: "~680 мс", options: { align: "center" } },
      { text: "0.991", options: { align: "center" } },
    ],
    [
      { text: "GPTZero API", options: {} },
      { text: "–", options: { align: "center" } },
      { text: "–", options: { align: "center" } },
      { text: ">1000 мс + желі", options: { align: "center", color: COLORS.red } },
      { text: "0.82–0.90", options: { align: "center", color: COLORS.red } },
    ],
  ];
  slide.addTable(rows, {
    x: 0.3, y: 1.25, w: 9.4, colW: [2.0, 1.6, 1.6, 2.4, 1.8],
    fontSize: 11, fontFace: "Arial", border: { pt: 0.5, color: "CCCCCC" }, rowH: 0.5,
  });

  slide.addText("Қорытынды: F1 −0.2…−0.5%, бірақ модель 2× жеңіл және 2× жылдам. Дипломдық жоба үшін минималды ресурспен максималды сапа.",
    { x: 0.3, y: 4.5, w: 9.4, h: 1.0, fontSize: 12, color: COLORS.primary, fontFace: "Arial", bold: true });

  slide.addText([
    { text: "• Оқыту стабильділігі: ", options: { bold: true, color: COLORS.primary } },
    { text: "қазіргі бейімді learning rate-тер үшін жақсы оптимизацияланған\n" },
    { text: "• Қолжетімділік: ", options: { bold: true, color: COLORS.primary } },
    { text: "Hugging Face экожүйесі, ONNX export дайын пайпладан өтеді\n" },
    { text: "• HC3 датасетімен үйлесімділік: ", options: { bold: true, color: COLORS.primary } },
    { text: "256 токен жеткілікті — жауаптың орташа ұзындығы < 150 токен" },
  ], { x: 0.3, y: 5.5, w: 9.4, h: 1.6, fontSize: 11, fontFace: "Arial", color: COLORS.dark, valign: "top" });
}

// ========== SLIDE 7b: WHY TF-IDF + LogReg ==========
{
  const slide = pptx.addSlide({ masterName: "MAIN" });
  slide.addText("Код моделі: TF-IDF + LogReg неліктен таңдалды", {
    x: 0.3, y: 0.2, w: 9, h: 0.6,
    fontSize: 22, color: COLORS.primary, fontFace: "Arial", bold: true,
  });
  slide.addText("Код үшін BERT қажет емес — төменгі өлшемді жіктеу жеткілікті",
    { x: 0.3, y: 0.85, w: 9.4, h: 0.3, fontSize: 11, color: COLORS.gray, italic: true, fontFace: "Arial" });

  const rows = [
    [
      { text: "Тәсіл", options: { bold: true, color: COLORS.white, fill: { color: COLORS.primary }, align: "center" } },
      { text: "F1", options: { bold: true, color: COLORS.white, fill: { color: COLORS.primary }, align: "center" } },
      { text: "Өлшемі", options: { bold: true, color: COLORS.white, fill: { color: COLORS.primary }, align: "center" } },
      { text: "Inference", options: { bold: true, color: COLORS.white, fill: { color: COLORS.primary }, align: "center" } },
      { text: "Түсіндірмелілік", options: { bold: true, color: COLORS.white, fill: { color: COLORS.primary }, align: "center" } },
    ],
    [
      { text: "TF-IDF + LogReg", options: { bold: true, fill: { color: "D5F5E3" } } },
      { text: "0.872", options: { align: "center", color: COLORS.green, bold: true } },
      { text: "~5 МБ", options: { align: "center", color: COLORS.green, bold: true } },
      { text: "<10 мс", options: { align: "center", color: COLORS.green, bold: true } },
      { text: "Жоғары", options: { align: "center", color: COLORS.green, bold: true } },
    ],
    [
      { text: "CodeBERT", options: {} },
      { text: "0.89", options: { align: "center" } },
      { text: "~500 МБ", options: { align: "center" } },
      { text: "~600 мс", options: { align: "center" } },
      { text: "Төмен", options: { align: "center" } },
    ],
    [
      { text: "GraphCodeBERT", options: {} },
      { text: "0.91", options: { align: "center" } },
      { text: "~500 МБ", options: { align: "center" } },
      { text: "~700 мс", options: { align: "center" } },
      { text: "Төмен", options: { align: "center" } },
    ],
  ];
  slide.addTable(rows, {
    x: 0.3, y: 1.25, w: 9.4, colW: [2.4, 1.4, 1.6, 1.8, 2.2],
    fontSize: 11, fontFace: "Arial", border: { pt: 0.5, color: "CCCCCC" }, rowH: 0.5,
  });

  slide.addText([
    { text: "Неге n-gram статистикасы жеткілікті:\n", options: { bold: true, color: COLORS.primary } },
    { text: "• AI-код үлгіден туады → таңбалаудың біртекті үлгілері (var аттары, пробел, идиомалар)\n" },
    { text: "• Адам коды көбірек вариация береді — бұл ерекшелік TF-IDF-пен жақсы ерекшеленеді\n" },
    { text: "• 5 МБ модель ~600 МБ BERT-пен салыстырғанда 100× жеңіл, ал F1 айырмасы < 0.04\n" },
    { text: "• ", options: { bold: true, color: COLORS.primary } },
    { text: "Классификациядағы әр белгіні тексеруге болады", options: { bold: true } },
    { text: " (coef_ массиві) — академиялық дау үшін маңызды" },
  ], { x: 0.3, y: 4.6, w: 9.4, h: 2.5, fontSize: 11, fontFace: "Arial", color: COLORS.dark, valign: "top" });
}

// ========== SLIDE 7c: EPOCHS + TRAINING LOSS ==========
{
  const slide = pptx.addSlide({ masterName: "MAIN" });
  slide.addText("Оқыту режимі: неліктен 2–3 эпоха", {
    x: 0.3, y: 0.2, w: 9, h: 0.6,
    fontSize: 22, color: COLORS.primary, fontFace: "Arial", bold: true,
  });
  slide.addText("Pretrained трансформерлер үшін 2–3 эпоха — HuggingFace ұсынымы (fine-tuning)",
    { x: 0.3, y: 0.85, w: 9.4, h: 0.3, fontSize: 11, color: COLORS.gray, italic: true, fontFace: "Arial" });

  const lossImg = imgPath("thesis/screenshots/training_loss_essay.png");
  if (lossImg) {
    slide.addImage({ path: lossImg, x: 0.3, y: 1.2, w: 5.6, h: 3.2 });
  }

  slide.addText([
    { text: "Нақты шығын динамикасы:\n", options: { bold: true, color: COLORS.primary } },
    { text: "• Step 50: loss = 0.50\n" },
    { text: "• Step 500 (0.4 эпоха): loss ≈ 0.07\n" },
    { text: "• Step 1250 (1 эпоха): loss ≈ 0.04\n" },
    { text: "• Step 2500 (2 эпоха): loss ≈ 0.02\n\n" },
    { text: "1 эпохадан кейін:\n", options: { bold: true, color: COLORS.green } },
    { text: "F1 = 0.98, loss тұрақтанды\n" },
    { text: "2 эпохадан кейін:\n", options: { bold: true, color: COLORS.green } },
    { text: "F1 = 0.986 (+0.6%), marginal gain\n" },
    { text: "3+ эпоха:\n", options: { bold: true, color: COLORS.red } },
    { text: "overfitting қаупі, val loss өседі" },
  ], { x: 6.1, y: 1.2, w: 3.6, h: 3.2, fontSize: 10, fontFace: "Arial", color: COLORS.dark, valign: "top" });

  slide.addText([
    { text: "Қорытынды: ", options: { bold: true, color: COLORS.primary } },
    { text: "2 эпоха — сапа мен қайта оқыту қаупі арасындағы оптималды нүкте. "},
    { text: "Код моделі үшін TF-IDF градиентсіз — сондықтан эпоха ұғымы жоқ; LogReg max_iter=1000 жеткілікті (сол конвергенция)." },
  ], { x: 0.3, y: 4.6, w: 9.4, h: 2.5, fontSize: 12, fontFace: "Arial", color: COLORS.dark, valign: "top" });
}

// ========== SLIDE 7d: WHY HC3 DATASET ==========
{
  const slide = pptx.addSlide({ masterName: "MAIN" });
  slide.addText("Датасет таңдауы", {
    x: 0.3, y: 0.2, w: 9, h: 0.6,
    fontSize: 22, color: COLORS.primary, fontFace: "Arial", bold: true,
  });
  slide.addText("Эссе үшін HC3, код үшін CodeSearchNet + Ollama llama3.2",
    { x: 0.3, y: 0.85, w: 9.4, h: 0.3, fontSize: 11, color: COLORS.gray, italic: true, fontFace: "Arial" });

  // Essay dataset
  slide.addShape(pptx.ShapeType.roundRect, { x: 0.3, y: 1.2, w: 4.6, h: 5.8, fill: { color: COLORS.lightGray }, line: { color: COLORS.accent, width: 1 }, rectRadius: 0.1 });
  slide.addText("HC3 (Human-ChatGPT Comparison)", { x: 0.45, y: 1.3, w: 4.4, h: 0.4, fontSize: 14, color: COLORS.primary, bold: true, fontFace: "Arial" });
  slide.addText([
    { text: "Көлемі: ", options: { bold: true } },
    { text: "≈ 52 000 жұп (26k адам + 26k AI)\n" },
    { text: "Дереккөз: ", options: { bold: true } },
    { text: "Hello-SimpleAI/HC3 (Hugging Face)\n" },
    { text: "Балансталған: ", options: { bold: true } },
    { text: "50/50 — class imbalance жоқ\n" },
    { text: "Тілі: ", options: { bold: true } },
    { text: "ағылшын (домен: reddit, finance, medicine, wiki)\n\n" },
    { text: "Неліктен:\n", options: { bold: true, color: COLORS.primary } },
    { text: "• ChatGPT бейтарап стилімен жарияланған негізгі academic benchmark\n" },
    { text: "• Бірнеше домен — overfitting азаяды\n" },
    { text: "• Мөлшері 50k > 24k альтернативалардан (OpenAI GPT-wiki)\n" },
    { text: "• Public + лицензияланған\n" },
  ], { x: 0.5, y: 1.75, w: 4.3, h: 5.2, fontSize: 10.5, fontFace: "Arial", color: COLORS.dark, valign: "top" });

  // Code dataset
  slide.addShape(pptx.ShapeType.roundRect, { x: 5.1, y: 1.2, w: 4.6, h: 5.8, fill: { color: COLORS.lightGray }, line: { color: COLORS.accent, width: 1 }, rectRadius: 0.1 });
  slide.addText("CodeSearchNet + Ollama llama3.2", { x: 5.25, y: 1.3, w: 4.4, h: 0.4, fontSize: 14, color: COLORS.primary, bold: true, fontFace: "Arial" });
  slide.addText([
    { text: "Көлемі: ", options: { bold: true } },
    { text: "≈ 5000 Python функциясы (адам) + ≈ 592 AI жауап\n" },
    { text: "Адам көзі: ", options: { bold: true } },
    { text: "GitHub репозиторийлерінен нақты өндірістік код\n" },
    { text: "AI көзі: ", options: { bold: true } },
    { text: "Ollama llama3.2 жергілікті генерация, 1-шот промпттар\n\n" },
    { text: "Неліктен жергілікті генерация:\n", options: { bold: true, color: COLORS.primary } },
    { text: "• Ақылы API керек емес — мыңдаған сұранысты ақысыз беру\n" },
    { text: "• Жеке жобалар тобына бейімделу еркіндігі\n" },
    { text: "• ChatGPT-тен айырмашылығы стилистика басқа — кейбір AI белгілерге шамадан тыс бейімделуден қорғайды\n\n" },
    { text: "Шектеу:\n", options: { bold: true, color: COLORS.orange } },
    { text: "AI-үлес аз (~10%) — class imbalance; SMOTE немесе class_weight='balanced' қолданамыз" },
  ], { x: 5.3, y: 1.75, w: 4.3, h: 5.2, fontSize: 10.5, fontFace: "Arial", color: COLORS.dark, valign: "top" });
}

// ========== SLIDE 7e: WHY ONNX RUNTIME ==========
{
  const slide = pptx.addSlide({ masterName: "MAIN" });
  slide.addText("Неге ONNX Runtime — PyTorch/Python serving емес", {
    x: 0.3, y: 0.2, w: 9.4, h: 0.6,
    fontSize: 22, color: COLORS.primary, fontFace: "Arial", bold: true,
  });

  const rows = [
    [
      { text: "Критерий", options: { bold: true, color: COLORS.white, fill: { color: COLORS.primary }, align: "center" } },
      { text: "ONNX Runtime (Java)", options: { bold: true, color: COLORS.white, fill: { color: COLORS.primary }, align: "center" } },
      { text: "Python Flask + PyTorch", options: { bold: true, color: COLORS.white, fill: { color: COLORS.primary }, align: "center" } },
      { text: "TorchServe", options: { bold: true, color: COLORS.white, fill: { color: COLORS.primary }, align: "center" } },
    ],
    [
      { text: "Тіл интеграциясы", options: { bold: true } },
      { text: "Native Java, бір JVM", options: { align: "center", color: COLORS.green } },
      { text: "HTTP пішіні, екі сервер", options: { align: "center" } },
      { text: "HTTP, Java client", options: { align: "center" } },
    ],
    [
      { text: "Кідіріс (~256 токен)", options: { bold: true } },
      { text: "340 мс", options: { align: "center", color: COLORS.green, bold: true } },
      { text: "340 мс + 30 мс HTTP", options: { align: "center" } },
      { text: "340 мс + 20 мс gRPC", options: { align: "center" } },
    ],
    [
      { text: "Тәуелділіктер", options: { bold: true } },
      { text: "2 jar файлы", options: { align: "center", color: COLORS.green } },
      { text: "Python + venv + torch", options: { align: "center", color: COLORS.red } },
      { text: "Docker + torchserve", options: { align: "center" } },
    ],
    [
      { text: "Жадта (~эссе моделі)", options: { bold: true } },
      { text: "~280 МБ", options: { align: "center" } },
      { text: "~800 МБ (torch + cuda)", options: { align: "center", color: COLORS.red } },
      { text: "~1.2 ГБ", options: { align: "center", color: COLORS.red } },
    ],
    [
      { text: "Қолдау", options: { bold: true } },
      { text: "Microsoft, Meta", options: { align: "center" } },
      { text: "Meta (PyTorch)", options: { align: "center" } },
      { text: "AWS (AMI)", options: { align: "center" } },
    ],
  ];
  slide.addTable(rows, {
    x: 0.3, y: 1.1, w: 9.4, colW: [2.4, 2.4, 2.4, 2.2],
    fontSize: 10.5, fontFace: "Arial", border: { pt: 0.5, color: "CCCCCC" }, rowH: 0.52,
  });

  slide.addText([
    { text: "Қорытынды: ", options: { bold: true, color: COLORS.primary } },
    { text: "бір JVM, бір jar, HTTP hop жоқ — latency төмен, deployment қарапайым. "},
    { text: "Диплом үшін бір университет серверіне орнату — Python stack-ты болдырмау шешуші." },
  ], { x: 0.3, y: 5.0, w: 9.4, h: 1.2, fontSize: 12, fontFace: "Arial", color: COLORS.dark, valign: "top" });

  // Add ROC curves as visual proof
  const essayRoc = imgPath("ml/eval/results/essay/roc_curve.png");
  const codeRoc = imgPath("ml/eval/results/code/roc_curve.png");
  if (essayRoc) {
    slide.addText("ROC — эссе (AUC=0.9997)", { x: 0.3, y: 6.05, w: 4.6, h: 0.25, fontSize: 10, color: COLORS.gray, align: "center", italic: true, fontFace: "Arial" });
    slide.addImage({ path: essayRoc, x: 0.3, y: 6.3, w: 4.6, h: 0.85 });
  }
  if (codeRoc) {
    slide.addText("ROC — код (AUC=0.9386)", { x: 5.1, y: 6.05, w: 4.6, h: 0.25, fontSize: 10, color: COLORS.gray, align: "center", italic: true, fontFace: "Arial" });
    slide.addImage({ path: codeRoc, x: 5.1, y: 6.3, w: 4.6, h: 0.85 });
  }
}

// ========== SLIDE 8: UI SCREENSHOTS – AUTH + STUDENT ==========
{
  const slide = pptx.addSlide({ masterName: "MAIN" });
  slide.addText("Веб-интерфейс: Аутентификация + Студент", {
    x: 0.3, y: 0.2, w: 9, h: 0.6,
    fontSize: 22, color: COLORS.primary, fontFace: "Arial", bold: true,
  });

  const screenshots = [
    { file: "thesis/screenshots/01_login.png", label: "Кіру беті", x: 0.2, y: 1.0 },
    { file: "thesis/screenshots/03_student_dashboard.png", label: "Студент бақылау тақтасы", x: 5.1, y: 1.0 },
    { file: "thesis/screenshots/04_student_profile.png", label: "Студент профилі + ML нәтижелер", x: 0.2, y: 4.0 },
    { file: "thesis/screenshots/02_register.png", label: "Тіркелу беті", x: 5.1, y: 4.0 },
  ];

  screenshots.forEach(s => {
    const img = imgPath(s.file);
    if (img) {
      slide.addImage({ path: img, x: s.x, y: s.y, w: 4.7, h: 2.6,
        shadow: { type: "outer", blur: 4, offset: 2, color: "999999", opacity: 0.3 },
      });
    }
    slide.addText(s.label, {
      x: s.x, y: s.y + 2.65, w: 4.7, h: 0.3,
      fontSize: 10, color: COLORS.gray, fontFace: "Arial", align: "center", italic: true,
    });
  });
}

// ========== SLIDE 9: UI SCREENSHOTS – TEACHER + ADMIN ==========
{
  const slide = pptx.addSlide({ masterName: "MAIN" });
  slide.addText("Веб-интерфейс: Оқытушы + Әкімші", {
    x: 0.3, y: 0.2, w: 9, h: 0.6,
    fontSize: 22, color: COLORS.primary, fontFace: "Arial", bold: true,
  });

  const screenshots = [
    { file: "thesis/screenshots/06_teacher_dashboard.png", label: "Оқытушы бақылау тақтасы", x: 0.2, y: 1.0 },
    { file: "thesis/screenshots/07_teacher_submissions.png", label: "Жіберілген жұмыстар", x: 5.1, y: 1.0 },
    { file: "thesis/screenshots/08_teacher_ml_expanded.png", label: "ML талдау нәтижелері (ашылған)", x: 0.2, y: 4.0 },
    { file: "thesis/screenshots/09_admin_dashboard.png", label: "Әкімші бақылау тақтасы", x: 5.1, y: 4.0 },
  ];

  screenshots.forEach(s => {
    const img = imgPath(s.file);
    if (img) {
      slide.addImage({ path: img, x: s.x, y: s.y, w: 4.7, h: 2.6,
        shadow: { type: "outer", blur: 4, offset: 2, color: "999999", opacity: 0.3 },
      });
    }
    slide.addText(s.label, {
      x: s.x, y: s.y + 2.65, w: 4.7, h: 0.3,
      fontSize: 10, color: COLORS.gray, fontFace: "Arial", align: "center", italic: true,
    });
  });
}

// ========== SLIDE 10: TESTING RESULTS ==========
{
  const slide = pptx.addSlide({ masterName: "MAIN" });
  slide.addText("Тестілеу нәтижелері", {
    x: 0.3, y: 0.2, w: 9, h: 0.6,
    fontSize: 24, color: COLORS.primary, fontFace: "Arial", bold: true,
  });

  // Big number
  slide.addShape(pptx.ShapeType.roundRect, {
    x: 0.3, y: 1.0, w: 2.8, h: 2.4,
    fill: { color: COLORS.green }, rectRadius: 0.1,
  });
  slide.addText("18/18", {
    x: 0.3, y: 1.0, w: 2.8, h: 1.4,
    fontSize: 42, color: COLORS.white, fontFace: "Arial", bold: true, align: "center", valign: "middle",
  });
  slide.addText("100% тесттер\nсәтті өтті", {
    x: 0.3, y: 2.2, w: 2.8, h: 1.0,
    fontSize: 14, color: COLORS.white, fontFace: "Arial", align: "center", valign: "top",
  });

  // Test categories
  const tests = [
    ["Public Pages (3)", "✓", COLORS.green],
    ["Authentication (3 роль)", "✓", COLORS.green],
    ["Dashboard Pages (5)", "✓", COLORS.green],
    ["Concurrent (10 параллель)", "✓", COLORS.green],
    ["ML Analysis (эссе+код)", "✓", COLORS.green],
    ["Rapid-Fire (50 реттік)", "✓", COLORS.green],
    ["Security Tests (403/302)", "✓", COLORS.green],
  ];

  tests.forEach((t, i) => {
    const y = 1.0 + i * 0.45;
    slide.addText(t[1], {
      x: 3.5, y, w: 0.4, h: 0.35,
      fontSize: 14, color: t[2], fontFace: "Arial", bold: true, align: "center", valign: "middle",
    });
    slide.addText(t[0], {
      x: 3.95, y, w: 3.5, h: 0.35,
      fontSize: 12, color: COLORS.dark, fontFace: "Arial", valign: "middle",
    });
  });

  // Performance metrics on right
  slide.addShape(pptx.ShapeType.roundRect, {
    x: 7.5, y: 1.0, w: 2.2, h: 2.4,
    fill: { color: COLORS.light }, rectRadius: 0.1,
  });
  slide.addText("Өнімділік", {
    x: 7.5, y: 1.0, w: 2.2, h: 0.5,
    fontSize: 13, color: COLORS.primary, fontFace: "Arial", bold: true, align: "center",
  });
  slide.addText("ML инференс:", {
    x: 7.6, y: 1.5, w: 2.0, h: 0.3,
    fontSize: 10, color: COLORS.gray, fontFace: "Arial",
  });
  slide.addText("~450 мс", {
    x: 7.6, y: 1.8, w: 2.0, h: 0.4,
    fontSize: 18, color: COLORS.accent, fontFace: "Arial", bold: true, align: "center",
  });
  slide.addText("50 rapid-fire:", {
    x: 7.6, y: 2.3, w: 2.0, h: 0.3,
    fontSize: 10, color: COLORS.gray, fontFace: "Arial",
  });
  slide.addText("avg 36мс", {
    x: 7.6, y: 2.55, w: 2.0, h: 0.4,
    fontSize: 18, color: COLORS.accent, fontFace: "Arial", bold: true, align: "center",
  });

  // Comparison table
  slide.addText("Бар шешімдермен салыстыру", {
    x: 0.3, y: 3.8, w: 9.4, h: 0.4,
    fontSize: 14, color: COLORS.primary, fontFace: "Arial", bold: true,
  });

  const compRows = [
    [{ text: "Критерий", options: { bold: true, color: "FFFFFF", fill: { color: COLORS.primary } } },
     { text: "Біздің платформа", options: { bold: true, color: "FFFFFF", fill: { color: COLORS.green } } },
     { text: "Turnitin AI", options: { bold: true, color: "FFFFFF", fill: { color: COLORS.primary } } },
     { text: "GPTZero", options: { bold: true, color: "FFFFFF", fill: { color: COLORS.primary } } }],
    [{ text: "Эссе F1" }, { text: "97.84%" }, { text: "~85-90%" }, { text: "~80-85%" }],
    [{ text: "Код анализі" }, { text: "✓ (87.15%)" }, { text: "✗" }, { text: "✗" }],
    [{ text: "Ашық код" }, { text: "✓" }, { text: "✗" }, { text: "✗" }],
    [{ text: "Тегін" }, { text: "✓" }, { text: "$3/студент" }, { text: "$10/ай" }],
    [{ text: "Локалды деректер" }, { text: "✓" }, { text: "✗ (cloud)" }, { text: "✗ (cloud)" }],
  ];

  slide.addTable(compRows, {
    x: 0.3, y: 4.2, w: 9.4,
    fontSize: 11, fontFace: "Arial",
    border: { pt: 0.5, color: "CCCCCC" },
    colW: [2.2, 2.4, 2.4, 2.4],
    rowH: [0.35, 0.3, 0.3, 0.3, 0.3, 0.3],
    autoPage: false,
  });
}

// ========== SLIDE 11: SCIENTIFIC NOVELTY ==========
{
  const slide = pptx.addSlide({ masterName: "MAIN" });
  slide.addText("Ғылыми жаңалық пен практикалық маңыздылығы", {
    x: 0.3, y: 0.2, w: 9, h: 0.6,
    fontSize: 22, color: COLORS.primary, fontFace: "Arial", bold: true,
  });

  // Left column - Scientific novelty
  slide.addShape(pptx.ShapeType.roundRect, {
    x: 0.3, y: 1.0, w: 4.5, h: 5.8,
    fill: { color: COLORS.light }, rectRadius: 0.1,
  });
  slide.addText("Ғылыми жаңалық", {
    x: 0.5, y: 1.1, w: 4.1, h: 0.4,
    fontSize: 16, color: COLORS.primary, fontFace: "Arial", bold: true,
  });

  const novelty = [
    "Трансформер (DistilBERT) мен классикалық ML (TF-IDF+LogReg) тәсілдерін ONNX арқылы бір JVM платформасында біріктіру",
    "Гетерогенді ML стекін Java экожүйесіне интеграциялаудың жарамды үлгісі",
    "HC3 + LTPhong деректер жиынтықтарында эмпирикалық нәтижелер",
    "Оқытушыға түсінікті кері байланыс дизайны (ықтималдық + түс кодтау + мәтіндік түсіндірме)",
  ];

  novelty.forEach((n, i) => {
    slide.addText(`${i + 1}.`, {
      x: 0.5, y: 1.7 + i * 1.15, w: 0.3, h: 0.3,
      fontSize: 14, color: COLORS.accent, fontFace: "Arial", bold: true,
    });
    slide.addText(n, {
      x: 0.8, y: 1.7 + i * 1.15, w: 3.8, h: 1.0,
      fontSize: 11, color: COLORS.dark, fontFace: "Arial", lineSpacingMultiple: 1.2,
    });
  });

  // Right column - Practical significance
  slide.addShape(pptx.ShapeType.roundRect, {
    x: 5.2, y: 1.0, w: 4.5, h: 5.8,
    fill: { color: "FEF9E7" }, rectRadius: 0.1,
  });
  slide.addText("Практикалық маңыздылығы", {
    x: 5.4, y: 1.1, w: 4.1, h: 0.4,
    fontSize: 16, color: COLORS.primary, fontFace: "Arial", bold: true,
  });

  const practical = [
    "Ашық бастапқы код — кез келген ЖОО тегін орната алады",
    "Локалды орнату — студент деректері сыртқы серверге жіберілмейді",
    "Модульдік архитектура — жаңа ML модельдерін оңай қосу",
    "Дайын платформа — admin, teacher, student рөлдері, Bootstrap 5 UI",
    "GitHub: github.com/Nardoopr/academic-integrity-platform",
  ];

  practical.forEach((p, i) => {
    slide.addText(`✓`, {
      x: 5.4, y: 1.7 + i * 0.95, w: 0.3, h: 0.3,
      fontSize: 14, color: COLORS.green, fontFace: "Arial", bold: true,
    });
    slide.addText(p, {
      x: 5.7, y: 1.7 + i * 0.95, w: 3.8, h: 0.8,
      fontSize: 11, color: COLORS.dark, fontFace: "Arial", lineSpacingMultiple: 1.2,
    });
  });
}

// ========== SLIDE 12: CONCLUSION ==========
{
  const slide = pptx.addSlide({ masterName: "MAIN" });
  slide.addText("Қорытынды", {
    x: 0.3, y: 0.2, w: 9, h: 0.6,
    fontSize: 24, color: COLORS.primary, fontFace: "Arial", bold: true,
  });

  const results = [
    { icon: "1", text: "ЖИ анықтау әдістеріне салыстырмалы талдау жүргізілді" },
    { icon: "2", text: "Spring Boot + PostgreSQL негізінде көп рөлді веб-платформа әзірленді" },
    { icon: "3", text: "DistilBERT эссе моделі оқытылды HC3+GPT-wiki-intro (F1=97.84%, ROC-AUC=99.90%)" },
    { icon: "4", text: "TF-IDF+LogReg код моделі оқытылды (F1=87.15%, ROC-AUC=93.86%)" },
    { icon: "5", text: "ONNX Runtime арқылы Python-сыз ML инференс іске асырылды" },
    { icon: "6", text: "Платформа толық тестіленді: 18/18 тест — 100% сәтті" },
  ];

  results.forEach((r, i) => {
    const y = 1.0 + i * 0.75;
    slide.addShape(pptx.ShapeType.ellipse, {
      x: 0.4, y: y + 0.05, w: 0.5, h: 0.5,
      fill: { color: COLORS.accent },
    });
    slide.addText(r.icon, {
      x: 0.4, y: y + 0.05, w: 0.5, h: 0.5,
      fontSize: 16, color: COLORS.white, fontFace: "Arial", bold: true, align: "center", valign: "middle",
    });
    slide.addText(r.text, {
      x: 1.1, y: y + 0.05, w: 8.4, h: 0.5,
      fontSize: 13, color: COLORS.dark, fontFace: "Arial", valign: "middle",
    });
  });

  // Future work
  slide.addShape(pptx.ShapeType.roundRect, {
    x: 0.3, y: 5.7, w: 9.4, h: 1.3,
    fill: { color: COLORS.light }, rectRadius: 0.1,
  });
  slide.addText("Дамыту перспективалары:", {
    x: 0.5, y: 5.75, w: 4, h: 0.35,
    fontSize: 12, color: COLORS.primary, fontFace: "Arial", bold: true,
  });
  slide.addText("Docker контейнеризация  •  REST API + Moodle интеграция  •  Көп тілді модельдер (қазақ, орыс)  •  Adversarial robustness  •  Explainable AI (SHAP/LIME)", {
    x: 0.5, y: 6.1, w: 9, h: 0.7,
    fontSize: 11, color: COLORS.gray, fontFace: "Arial", lineSpacingMultiple: 1.3,
  });
}

// ========== SLIDE 13: THANK YOU ==========
{
  const slide = pptx.addSlide();
  slide.background = { color: COLORS.primary };

  slide.addText("Назарларыңызға рахмет!", {
    x: 0.5, y: 1.5, w: 9, h: 1.5,
    fontSize: 36, color: COLORS.white, fontFace: "Arial", bold: true, align: "center",
  });

  slide.addShape(pptx.ShapeType.rect, { x: 3, y: 3.2, w: 4, h: 0.02, fill: { color: COLORS.accent } });

  slide.addText("Қалиақпар Нартау", {
    x: 0.5, y: 3.6, w: 9, h: 0.5,
    fontSize: 18, color: "D6EAF8", fontFace: "Arial", align: "center",
  });
  slide.addText("Топ: 6B06104 – Ақпараттық технологиялар", {
    x: 0.5, y: 4.1, w: 9, h: 0.4,
    fontSize: 14, color: "85C1E9", fontFace: "Arial", align: "center",
  });

  slide.addText("github.com/Nardoopr/academic-integrity-platform", {
    x: 0.5, y: 5.2, w: 9, h: 0.4,
    fontSize: 13, color: "AED6F1", fontFace: "Arial", align: "center",
  });

  slide.addText("Астана, 2025", {
    x: 0.5, y: 6.5, w: 9, h: 0.4,
    fontSize: 14, color: COLORS.white, fontFace: "Arial", align: "center",
  });
}

// ========== GENERATE ==========
const outPath = path.resolve(__dirname, "presentation.pptx");
pptx.writeFile({ fileName: outPath }).then(() => {
  const size = (fs.statSync(outPath).size / 1024 / 1024).toFixed(2);
  console.log(`[OK] ${outPath} (${size} MB) — ${pptx.slides.length} slides`);
}).catch(err => {
  console.error("ERROR:", err);
  process.exit(1);
});
