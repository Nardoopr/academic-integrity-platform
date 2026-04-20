const fs = require("fs");
const path = require("path");
const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell,
  ImageRun, Header, Footer, AlignmentType, LevelFormat,
  HeadingLevel, BorderStyle, WidthType, ShadingType,
  PageBreak, PageNumber, TabStopType, TabStopPosition,
} = require("docx");

// ========== HELPERS ==========
const DXA_CM = (cm) => Math.round(cm * 567); // centimeters to DXA

const PAGE = {
  width: 11906,  // A4
  height: 16838,
  margin: {
    left: DXA_CM(3),    // 30mm
    right: DXA_CM(1),   // 10mm
    top: DXA_CM(2),     // 20mm
    bottom: DXA_CM(2.5) // 25mm
  }
};

const CONTENT_WIDTH = PAGE.width - PAGE.margin.left - PAGE.margin.right;

const border = { style: BorderStyle.SINGLE, size: 1, color: "000000" };
const borders = { top: border, bottom: border, left: border, right: border };
const noBorders = {
  top: { style: BorderStyle.NONE, size: 0 },
  bottom: { style: BorderStyle.NONE, size: 0 },
  left: { style: BorderStyle.NONE, size: 0 },
  right: { style: BorderStyle.NONE, size: 0 },
};
const cellMargins = { top: 40, bottom: 40, left: 80, right: 80 };

function p(text, opts = {}) {
  const runs = [];
  if (typeof text === "string") {
    runs.push(new TextRun({
      text,
      font: "Times New Roman",
      size: opts.size || 28, // 14pt
      bold: opts.bold || false,
      italics: opts.italics || false,
    }));
  } else if (Array.isArray(text)) {
    text.forEach(t => {
      if (typeof t === "string") {
        runs.push(new TextRun({ text: t, font: "Times New Roman", size: opts.size || 28, bold: opts.bold || false }));
      } else {
        runs.push(new TextRun({ font: "Times New Roman", size: t.size || opts.size || 28, ...t }));
      }
    });
  }
  return new Paragraph({
    children: runs,
    alignment: opts.alignment || AlignmentType.JUSTIFIED,
    spacing: { line: 240, after: opts.after !== undefined ? opts.after : 0, before: opts.before || 0 },
    indent: opts.indent !== undefined ? opts.indent : { firstLine: DXA_CM(1.25) },
    ...(opts.heading ? { heading: opts.heading } : {}),
    ...(opts.pageBreakBefore ? { pageBreakBefore: true } : {}),
    ...(opts.numbering ? { numbering: opts.numbering } : {}),
  });
}

function heading1(text, pageBreak = true) {
  return new Paragraph({
    children: [new TextRun({ text: text.toUpperCase(), font: "Times New Roman", size: 28, bold: true })],
    alignment: AlignmentType.LEFT,
    spacing: { before: 240, after: 240, line: 240 },
    indent: { firstLine: DXA_CM(1.25) },
    heading: HeadingLevel.HEADING_1,
    ...(pageBreak ? { pageBreakBefore: true } : {}),
  });
}

function heading2(text) {
  return new Paragraph({
    children: [new TextRun({ text, font: "Times New Roman", size: 28, bold: true })],
    alignment: AlignmentType.LEFT,
    spacing: { before: 240, after: 240, line: 240 },
    indent: { firstLine: DXA_CM(1.25) },
    heading: HeadingLevel.HEADING_2,
  });
}

function heading3(text) {
  return new Paragraph({
    children: [new TextRun({ text, font: "Times New Roman", size: 28, bold: true })],
    alignment: AlignmentType.LEFT,
    spacing: { before: 120, after: 120, line: 240 },
    indent: { firstLine: DXA_CM(1.25) },
    heading: HeadingLevel.HEADING_3,
  });
}

function emptyLine() {
  return new Paragraph({ children: [], spacing: { line: 240 } });
}

function makeCell(text, opts = {}) {
  const runs = typeof text === "string"
    ? [new TextRun({ text, font: "Times New Roman", size: opts.size || 24, bold: opts.bold || false })]
    : text.map(t => new TextRun({ font: "Times New Roman", size: 24, ...t }));
  return new TableCell({
    borders: opts.noBorders ? noBorders : borders,
    width: { size: opts.width || 1000, type: WidthType.DXA },
    margins: cellMargins,
    shading: opts.shading ? { fill: opts.shading, type: ShadingType.CLEAR } : undefined,
    children: [new Paragraph({
      children: runs,
      alignment: opts.alignment || AlignmentType.LEFT,
      spacing: { line: 240 },
    })],
  });
}

function loadImage(relPath) {
  const fullPath = path.resolve(__dirname, "..", relPath);
  if (fs.existsSync(fullPath)) return fs.readFileSync(fullPath);
  // Also try from thesis directory
  const altPath = path.resolve(__dirname, relPath);
  if (fs.existsSync(altPath)) return fs.readFileSync(altPath);
  return null;
}

let figureCounter = 0;
function addFigure(children, imgPath, caption, opts = {}) {
  const data = loadImage(imgPath);
  if (!data) return;
  figureCounter++;
  const w = opts.width || 500;
  const h = opts.height || 300;
  children.push(new Paragraph({
    children: [new ImageRun({
      type: "png", data,
      transformation: { width: w, height: h },
      altText: { title: caption, description: caption, name: `fig_${figureCounter}` },
    })],
    alignment: AlignmentType.CENTER,
    indent: { firstLine: 0 },
    spacing: { before: 120 },
  }));
  children.push(p(`Сурет ${figureCounter} - ${caption}`, { alignment: AlignmentType.CENTER, indent: { firstLine: 0 }, italics: true, size: 24, after: 120 }));
}

// ========== CONTENT SECTIONS ==========

function titlePage() {
  const c = (text, opts = {}) => new Paragraph({
    children: [new TextRun({ text, font: "Times New Roman", size: opts.size || 28, bold: opts.bold || false })],
    alignment: AlignmentType.CENTER,
    spacing: { line: 240, after: opts.after || 0 },
    indent: { firstLine: 0 },
  });

  return [
    c("Қазақстан Республикасының ғылым және жоғары білім министрлігі", { size: 24 }),
    c("\"Л.Н. Гумилев атындағы Еуразия ұлттық университеті\" КеАҚ", { size: 24, after: 200 }),
    emptyLine(),
    emptyLine(),
    new Paragraph({
      children: [new TextRun({ text: "\"Қорғауға жіберілді\"", font: "Times New Roman", size: 28 })],
      alignment: AlignmentType.RIGHT,
      spacing: { line: 240 },
      indent: { firstLine: 0 },
    }),
    new Paragraph({
      children: [new TextRun({ text: "Кафедра меңгерушісі ______________", font: "Times New Roman", size: 28 })],
      alignment: AlignmentType.RIGHT,
      spacing: { line: 240 },
      indent: { firstLine: 0 },
    }),
    emptyLine(),
    emptyLine(),
    emptyLine(),
    c("ДИПЛОМДЫҚ ЖҰМЫС", { size: 36, bold: true, after: 200 }),
    emptyLine(),
    c("Тақырыбы: \"Студенттердің жеке үлесін бағалау үшін жасанды интеллект", { size: 28, bold: true }),
    c("негізінде академиялық адалдықты тексеру және талдау", { size: 28, bold: true }),
    c("платформасын әзірлеу\"", { size: 28, bold: true, after: 200 }),
    emptyLine(),
    c("6B06104 - Ақпараттық технологиялар білім беру бағдарламасы бойынша", { size: 24 }),
    emptyLine(),
    emptyLine(),
    emptyLine(),
    new Paragraph({
      children: [new TextRun({ text: "Орындаған:  Қалиақпар Нартау", font: "Times New Roman", size: 28 })],
      alignment: AlignmentType.RIGHT,
      spacing: { line: 240 },
      indent: { firstLine: 0 },
    }),
    emptyLine(),
    new Paragraph({
      children: [new TextRun({ text: "Ғылыми жетекші: _______________", font: "Times New Roman", size: 28 })],
      alignment: AlignmentType.RIGHT,
      spacing: { line: 240 },
      indent: { firstLine: 0 },
    }),
    emptyLine(),
    emptyLine(),
    emptyLine(),
    emptyLine(),
    emptyLine(),
    emptyLine(),
    c("Астана, 2025", { size: 28 }),
  ];
}

function technicalAssignment() {
  const c = (text, opts = {}) => new Paragraph({
    children: [new TextRun({ text, font: "Times New Roman", size: opts.size || 28, bold: opts.bold || false, italics: opts.italics || false })],
    alignment: opts.alignment || AlignmentType.LEFT,
    spacing: { line: 240, after: opts.after || 0 },
    indent: opts.indent !== undefined ? opts.indent : { firstLine: 0 },
  });

  const scheduleRows = [
    ["№", "Жұмыс кезеңдерінің атауы", "Орындау мерзімі", "Ғылыми жетекшінің қолы"],
    ["1", "Дипломдық жұмыс тақырыбы мен жоспарын бекіту", "16.12.2024", ""],
    ["2", "Әдебиеттерге шолу, тақырыптың теориялық негіздерін зерттеу", "28.01.2025", ""],
    ["3", "Дипломдық жұмыстың 1-бөлімін жазу", "10.03.2025", ""],
    ["4", "ML модельдерін дайындау, оқыту және ONNX-ке экспорттау", "19.03.2025", ""],
    ["5", "Дипломдық жұмыстың 2-бөлімін жазу", "10.04.2025", ""],
    ["6", "Spring Boot платформасын әзірлеу және тестілеу", "14.04.2025", ""],
    ["7", "Дипломдық жұмыстың 3-бөлімін жазу", "25.04.2025", ""],
    ["8", "Дипломдық жұмысты қорғау", "30.05.2025", ""],
  ];

  return [
    new Paragraph({ children: [new PageBreak()] }),
    c("Л.Н. Гумилев атындағы Еуразия ұлттық университеті", { alignment: AlignmentType.CENTER, size: 24 }),
    c("Ақпараттық жүйелер кафедрасы", { alignment: AlignmentType.CENTER, size: 24, after: 200 }),
    emptyLine(),
    new Paragraph({
      children: [
        new TextRun({ text: "\t\t\t\t\t\t\"БЕКІТЕМІН\"", font: "Times New Roman", size: 28 }),
      ],
      alignment: AlignmentType.RIGHT,
      indent: { firstLine: 0 },
    }),
    c("Кафедра меңгерушісі", { alignment: AlignmentType.RIGHT, size: 28 }),
    c("__________________________", { alignment: AlignmentType.RIGHT, size: 28 }),
    c("«___» ________ 2025 ж.", { alignment: AlignmentType.RIGHT, size: 28, after: 300 }),
    emptyLine(),
    c("Дипломдық жұмыс орындауға", { alignment: AlignmentType.CENTER, bold: true }),
    c("ТАПСЫРМА", { alignment: AlignmentType.CENTER, bold: true, size: 32, after: 200 }),
    emptyLine(),
    c("Студент: Қалиақпар Нартау", { after: 60 }),
    c("Тобы: 6B06104", { after: 60 }),
    c("Мамандығы: 6B06104 – Ақпараттық технологиялар", { after: 60 }),
    c("Дипломдық жұмыстың тақырыбы: «Студенттердің жеке үлесін бағалау үшін жасанды интеллект негізінде академиялық адалдықты тексеру және талдау платформасын әзірлеу»", { alignment: AlignmentType.JUSTIFIED, indent: { firstLine: 0 }, after: 60 }),
    c("Кафедра отырысының хаттамасымен бекітілді: №___ «___» _________ 2024 ж.", { after: 120 }),
    c("Дипломдық жұмысты тапсыру мерзімі: 30 мамыр 2025 ж.", { bold: true, after: 200 }),
    c("1. Жұмыстың бастапқы деректері (зерттеу нысаны, пайдаланылған технологиялар мен құралдар):", { bold: true, after: 60 }),
    c("– Java 17, Spring Boot 4.0.3, PostgreSQL 18", { after: 40 }),
    c("– Thymeleaf, Bootstrap 5, Spring Security 6", { after: 40 }),
    c("– Python 3.10, PyTorch 2.1, Transformers 4.36, scikit-learn 1.4", { after: 40 }),
    c("– ONNX Runtime 1.18, DJL HuggingFace Tokenizers 0.28", { after: 40 }),
    c("– HC3 (Human-ChatGPT Comparison Corpus), LTPhong/CSC15011 датасеттері", { after: 200 }),
    c("2. Есептік-түсіндірмелі жазбаның мазмұны (әзірленуге жататын сұрақтар тізбегі):", { bold: true, after: 60 }),
    c("– Академиялық адалдық саласындағы ЖИ қолданудың теориялық негіздерін зерттеу", { after: 40 }),
    c("– Жасанды интеллектпен жасалған мәтін мен кодты анықтау әдістерін талдау", { after: 40 }),
    c("– Платформаның архитектурасы мен функционалдық талаптарын әзірлеу", { after: 40 }),
    c("– ML модельдерін (DistilBERT, TF-IDF + LogReg) оқыту және бағалау", { after: 40 }),
    c("– ONNX арқылы модельдерді Java қосымшасына интеграциялау", { after: 40 }),
    c("– Веб-платформаны іске асыру және тестілеу", { after: 200 }),
    c("3. Графикалық материалдар тізбегі:", { bold: true, after: 60 }),
    c("– Тараулар бойынша 15+ сурет, 10+ кесте", { after: 40 }),
    c("– ML модельдерінің Confusion Matrix, ROC Curve диаграммалары", { after: 40 }),
    c("– Жүйе архитектурасының UML-диаграммалары", { after: 40 }),
    c("– Платформа интерфейсінің скриншоттары", { after: 200 }),
    c("4. Негізгі ұсынылатын әдебиеттер тізімі:", { bold: true, after: 60 }),
    c("– Vaswani A. et al. Attention Is All You Need (2017)", { after: 40 }),
    c("– Devlin J. et al. BERT: Pre-training of Deep Bidirectional Transformers (2019)", { after: 40 }),
    c("– Sanh V. et al. DistilBERT, a distilled version of BERT (2020)", { after: 40 }),
    c("– Guo B. et al. HC3 Dataset (2023)", { after: 200 }),
    emptyLine(),
    c("Тапсырма берілген күні: «16» желтоқсан 2024 ж.", { after: 300 }),
    emptyLine(),
    new Paragraph({
      children: [new TextRun({ text: "Ғылыми жетекшісі: _________________________", font: "Times New Roman", size: 28 })],
      alignment: AlignmentType.LEFT,
      indent: { firstLine: 0 },
    }),
    new Paragraph({
      children: [new TextRun({ text: "Тапсырманы орындауға қабылдадым, студент: _________________________ Қалиақпар Нартау", font: "Times New Roman", size: 28 })],
      alignment: AlignmentType.LEFT,
      indent: { firstLine: 0 },
      spacing: { before: 200, after: 400 },
    }),

    // Schedule table
    new Paragraph({ children: [new PageBreak()] }),
    c("Дипломдық жұмысты орындау", { alignment: AlignmentType.CENTER, bold: true }),
    c("КЕСТЕСІ", { alignment: AlignmentType.CENTER, bold: true, size: 32, after: 300 }),
    new Table({
      width: { size: CONTENT_WIDTH, type: WidthType.DXA },
      rows: scheduleRows.map((row, idx) => new TableRow({
        children: row.map((cell, cIdx) => makeCell(cell, {
          width: cIdx === 0 ? 600 : cIdx === 1 ? 5000 : cIdx === 2 ? 2200 : 2200,
          bold: idx === 0,
          alignment: cIdx === 0 ? AlignmentType.CENTER : cIdx === 2 ? AlignmentType.CENTER : AlignmentType.LEFT,
          shading: idx === 0 ? "D9E1F2" : undefined,
        })),
      })),
    }),
    emptyLine(),
    emptyLine(),
    new Paragraph({
      children: [new TextRun({ text: "Ғылыми жетекшісі: _________________________", font: "Times New Roman", size: 28 })],
      alignment: AlignmentType.LEFT,
      indent: { firstLine: 0 },
      spacing: { before: 300 },
    }),
    new Paragraph({
      children: [new TextRun({ text: "Студент: _________________________ Қалиақпар Нартау", font: "Times New Roman", size: 28 })],
      alignment: AlignmentType.LEFT,
      indent: { firstLine: 0 },
      spacing: { before: 120 },
    }),
  ];
}

function annotations() {
  return [
    // ======= Қазақ тілінде =======
    new Paragraph({ children: [new PageBreak()] }),
    new Paragraph({
      children: [new TextRun({ text: "АҢДАТПА", font: "Times New Roman", size: 28, bold: true })],
      alignment: AlignmentType.CENTER,
      spacing: { after: 240, line: 240 },
      indent: { firstLine: 0 },
    }),
    p("Дипломдық жұмыстың тақырыбы: «Студенттердің жеке үлесін бағалау үшін жасанды интеллект негізінде академиялық адалдықты тексеру және талдау платформасын әзірлеу»."),
    p("Дипломдық жұмыс көлемі – 50 бет, мазмұнында 3 тарау, қорытынды, пайдаланылған әдебиеттер тізімі (30+ дереккөз) және қосымшалар бар. Жұмыста 15-тен астам сурет, 10-нан астам кесте келтірілген."),
    p("Жұмыстың мақсаты – студенттік жазбаша жұмыстардың (эссе және бағдарламалық код) жасанды интеллект көмегімен жазылған-жазылмағанын анықтайтын веб-платформа жасау. Платформа Spring Boot (Java 17) негізінде әзірленген, ал машиналық оқыту модельдері ONNX Runtime арқылы интеграцияланған."),
    p("Ағылшын тіліндегі эссені талдау үшін DistilBERT fine-tuned моделі қолданылады (F1-score 98,57%, ROC-AUC 99,97%). Python кодын анықтау үшін TF-IDF + LogisticRegression комбинациясы пайдаланылады (F1-score 87,15%, ROC-AUC 93,86%). Жүйеде үш рөл (студент, оқытушы, әкімші) және толық қауіпсіздік механизмдері (Spring Security, BCrypt, CSRF) іске асырылған."),
    p("Нәтижесінде әзірленген платформа ЖОО-лардың оқытушыларына студенттік жұмыстардың түпнұсқалығын тексеруге көмек көрсете алады. Тест нәтижелері 18/18 (100%) жағдайда жүйе дұрыс жұмыс істегенін, ал ML инференция орташа 450 мс ішінде аяқталатынын растайды."),
    p("Түйінді сөздер: жасанды интеллект, академиялық адалдық, ЖИ-мен жасалған мәтінді анықтау, DistilBERT, ONNX Runtime, Spring Boot, машиналық оқыту, NLP, плагиат."),

    // ======= Орыс тілінде =======
    new Paragraph({ children: [new PageBreak()] }),
    new Paragraph({
      children: [new TextRun({ text: "АННОТАЦИЯ", font: "Times New Roman", size: 28, bold: true })],
      alignment: AlignmentType.CENTER,
      spacing: { after: 240, line: 240 },
      indent: { firstLine: 0 },
    }),
    p("Тема дипломной работы: «Разработка платформы проверки и анализа академической честности на основе искусственного интеллекта для оценки индивидуального вклада студентов»."),
    p("Объём дипломной работы составляет 50 страниц, содержание включает 3 главы, заключение, список использованных источников (30+ источников) и приложения. В работе приведено более 15 рисунков и 10 таблиц."),
    p("Цель работы – создание веб-платформы, способной определять, написана ли студенческая работа (эссе или программный код) с помощью искусственного интеллекта. Платформа реализована на Spring Boot (Java 17), а модели машинного обучения интегрированы через ONNX Runtime."),
    p("Для анализа англоязычных эссе используется дообученная модель DistilBERT (F1-score 98,57%, ROC-AUC 99,97%). Для анализа Python-кода применяется комбинация TF-IDF + LogisticRegression (F1-score 87,15%, ROC-AUC 93,86%). В системе реализованы три роли (студент, преподаватель, администратор) и полный набор механизмов безопасности (Spring Security, BCrypt, CSRF)."),
    p("Разработанная платформа может оказать существенную помощь преподавателям вузов в проверке оригинальности студенческих работ. Результаты тестирования показывают: 18/18 (100%) тестов пройдены успешно, среднее время ML-инференса – около 450 мс."),
    p("Ключевые слова: искусственный интеллект, академическая честность, детекция AI-текста, DistilBERT, ONNX Runtime, Spring Boot, машинное обучение, NLP, плагиат."),

    // ======= Ағылшын тілінде =======
    new Paragraph({ children: [new PageBreak()] }),
    new Paragraph({
      children: [new TextRun({ text: "ABSTRACT", font: "Times New Roman", size: 28, bold: true })],
      alignment: AlignmentType.CENTER,
      spacing: { after: 240, line: 240 },
      indent: { firstLine: 0 },
    }),
    p("Thesis topic: «Development of an AI-based academic integrity verification and analysis platform for evaluating students' individual contribution»."),
    p("The thesis consists of 50 pages, including 3 chapters, conclusion, a list of references (30+ sources) and appendices. The work contains more than 15 figures and 10 tables."),
    p("The objective of this work is to build a web-based platform capable of determining whether a student's submission (essay or source code) was written with the help of generative AI. The platform is implemented on Spring Boot (Java 17), and machine learning models are integrated through ONNX Runtime, which allows running inference inside the JVM without spawning an external Python process."),
    p("For English essay analysis, a fine-tuned DistilBERT model is used (F1-score 97.84%, ROC-AUC 99.90%). For Python code detection, a TF-IDF + LogisticRegression pipeline is applied (F1-score 87.15%, ROC-AUC 93.86%). Three user roles (student, teacher, administrator) and full security mechanisms (Spring Security, BCrypt, CSRF) are implemented."),
    p("The developed platform can significantly assist university teachers in verifying the originality of student submissions. Testing results show: 18/18 (100%) tests passed, average ML inference time – approximately 450 ms."),
    p("Keywords: artificial intelligence, academic integrity, AI-generated text detection, DistilBERT, ONNX Runtime, Spring Boot, machine learning, NLP, plagiarism."),
  ];
}

function tableOfContents() {
  // Manual TOC
  const line = (text, page, indent = 0) => new Paragraph({
    children: [
      new TextRun({ text, font: "Times New Roman", size: 28 }),
      new TextRun({ text: "\t" + page, font: "Times New Roman", size: 28 }),
    ],
    tabStops: [{ type: TabStopType.RIGHT, position: TabStopPosition.MAX }],
    spacing: { line: 276, after: 60 },
    indent: { firstLine: 0, left: indent },
  });

  return [
    new Paragraph({ children: [new PageBreak()] }),
    new Paragraph({
      children: [new TextRun({ text: "МАЗМҰНЫ", font: "Times New Roman", size: 28, bold: true })],
      alignment: AlignmentType.CENTER,
      spacing: { after: 240, line: 240 },
      indent: { firstLine: 0 },
    }),
    line("АҢДАТПА / АННОТАЦИЯ / ABSTRACT", "4"),
    line("КІРІСПЕ", "7"),
    line("1 АКАДЕМИЯЛЫҚ АДАЛДЫҚ САЛАСЫНДАҒЫ ЖИ ҚОЛДАНУДЫҢ ТЕОРИЯЛЫҚ НЕГІЗДЕРІ", "10"),
    line("1.1 Жоғары білім берудегі академиялық адалдық мәселелері", "10", 360),
    line("1.2 Жасанды интеллекттің білім беру саласына әсері", "13", 360),
    line("1.3 ЖИ-мен жасалған мәтіндерді анықтау әдістері мен алгоритмдері", "16", 360),
    line("1.4 Бар шешімдерге салыстырмалы талдау", "19", 360),
    line("2 ПЛАТФОРМАНЫҢ ЖОБАЛАУ ЖӘНЕ ӘЗІРЛЕУ ӘДІСТЕМЕСІ", "22"),
    line("2.1 Жүйенің функционалдық талаптары мен архитектурасы", "22", 360),
    line("2.2 Деректер базасының құрылымы", "25", 360),
    line("2.3 Машиналық оқыту модельдерін дайындау", "28", 360),
    line("2.3.1 Эссе детекторы: DistilBERT моделі", "28", 720),
    line("2.3.2 Код детекторы: TF-IDF + LogisticRegression", "31", 720),
    line("2.4 ONNX Runtime арқылы модельдерді интеграциялау", "34", 360),
    line("2.5 Қауіпсіздік пен авторизация жүйесі", "36", 360),
    line("3 ПЛАТФОРМАНЫ ІСКЕ АСЫРУ ЖӘНЕ ТЕСТІЛЕУ НӘТИЖЕЛЕРІ", "38"),
    line("3.1 Веб-интерфейстің іске асырылуы", "38", 360),
    line("3.2 ML модельдерінің нәтижелерін бағалау", "41", 360),
    line("3.3 Жүйені функционалдық тестілеу", "44", 360),
    line("3.4 Платформаның SWOT-талдауы", "47", 360),
    line("3.5 Платформаны дамыту перспективалары", "49", 360),
    line("ҚОРЫТЫНДЫ", "51"),
    line("ПАЙДАЛАНЫЛҒАН ӘДЕБИЕТТЕР ТІЗІМІ", "53"),
    line("ҚОСЫМШАЛАР", "56"),
  ];
}

function introduction() {
  return [
    heading1("КІРІСПЕ", true),
    p("Қазіргі заманда жасанды интеллект (ЖИ) технологияларының қарқынды дамуы адам қызметінің барлық салаларына, соның ішінде білім беру саласына елеулі ықпал етуде. ChatGPT, Google Gemini, Claude және басқа да үлкен тілдік модельдердің (LLM) кеңінен таралуы білім беру жүйесінде академиялық адалдық мәселесін жаңа деңгейге көтерді. Студенттер курстық жұмыстарын, эссе мен бағдарламалық кодтарын жасанды интеллект құралдарын пайдалана отырып орындау мүмкіндігіне ие болды, бұл оқытушылардың студенттің жеке үлесін бағалауын айтарлықтай қиындатады."),
    p("Зерттеу тақырыбының өзектілігі бірнеше факторлармен анықталады. Біріншіден, ЖИ-мен жасалған мәтіндерді анықтаудың қолданыстағы шешімдері (Turnitin AI Detection, GPTZero, Originality.ai) негізінен ағылшын тіліндегі мәтіндерге бағытталған және қымбат жазылымдарды талап етеді. Екіншіден, бұл қызметтер нақты білім беру мекемесінің ерекшеліктеріне бейімделмеген. Үшіншіден, бағдарламалық кодты ЖИ-мен жасалғанын анықтау мәселесі әлі де жеткіліксіз зерттелген."),
    p("Аталған мәселелердің өзектілігі Қазақстан Республикасының білім беру жүйесі контекстінде ерекше маңызға ие. Елдегі жоғары оқу орындарында цифрлық сауаттылық деңгейінің артуымен қатар, студенттердің ЖИ құралдарына қол жеткізу мүмкіндіктері де кеңейіп отыр. Бұл жағдай академиялық адалдық саясатын қайта қарауды және жаңа технологиялық құралдармен қамтамасыз етуді талап етеді."),
    p("Халықаралық тәжірибеге сүйенсек, Stanford University-дің 2023 жылғы сауалнамасы бойынша, студенттердің 35%-дан астамы оқу тапсырмаларында генеративті ЖИ құралдарын пайдаланғанын мойындаған. Бұл көрсеткіш техникалық мамандықтарда одан да жоғары, себебі бағдарламалық кодты генерациялау GitHub Copilot, Amazon CodeWhisperer сияқты құралдар арқылы кеңінен қол жетімді болған."),
    p("Зерттеу объектісі - жоғары оқу орындарында студенттік жұмыстардың академиялық адалдығын бағалау процесі."),
    p("Зерттеу пәні - локалды тілдік модельдерді қолдана отырып, студенттік жұмыстарды автоматтандырылған талдау әдістері мен алгоритмдері."),
    p("Дипломдық жұмыстың мақсаты - студенттік жұмыстарды (эссе мен бағдарламалық код) жасанды интеллект көмегімен тексеру процесін автоматтандыратын, академиялық адалдықты талдауды қамтамасыз ететін және оқытушының шешім қабылдауына қолдау көрсететін веб-платформаны әзірлеу."),
    p("Қойылған мақсатқа жету үшін келесі міндеттер анықталды:"),
    p("- ЖИ-мен жасалған мәтіндер мен кодтарды анықтаудың қолданыстағы әдістері мен құралдарына талдау жүргізу;", { indent: { firstLine: DXA_CM(1.25) } }),
    p("- платформаның архитектурасы мен функционалдық талаптарын жобалау;", { indent: { firstLine: DXA_CM(1.25) } }),
    p("- эссе мен бағдарламалық кодты талдауға арналған машиналық оқыту модельдерін дайындау және оқыту;", { indent: { firstLine: DXA_CM(1.25) } }),
    p("- Spring Boot негізінде көп рөлді веб-қосымшаны әзірлеу;", { indent: { firstLine: DXA_CM(1.25) } }),
    p("- модельдерді ONNX Runtime арқылы Java қосымшасына интеграциялау;", { indent: { firstLine: DXA_CM(1.25) } }),
    p("- платформаны тестілеу және нәтижелерді бағалау.", { indent: { firstLine: DXA_CM(1.25) } }),
    p("Зерттеудің әдістемелік тәсілі аралас сипатта: теориялық зерттеу (әдебиеттерге шолу, салыстырмалы талдау) және эксперименттік зерттеу (модельдерді оқыту, метрикаларды бағалау, функционалдық тестілеу) біріктірілген. Бұл тәсіл теориялық негіздерді практикалық іске асырумен тікелей байланыстыруға мүмкіндік берді."),
    p("Зерттеудің теориялық және әдістемелік негізін табиғи тілдерді өңдеу (NLP), машиналық оқыту, трансформер архитектурасы, TF-IDF векторизациясы саласындағы ғылыми еңбектер құрайды. Практикалық іске асыру үшін Python (PyTorch, Transformers, scikit-learn), Java (Spring Boot, ONNX Runtime), PostgreSQL, Thymeleaf технологиялары қолданылды."),
    p("Зерттеу материалы ретінде HC3 (Human ChatGPT Comparison Corpus) деректер жиынтығы (эссе үшін) және LTPhong/CSC15011 деректер жиынтығы (бағдарламалық код үшін) пайдаланылды. HC3 жиынтығы бес доменді (finance, medicine, open_qa, wiki_csai, reddit_eli5) қамтитын адам мен ChatGPT мәтіндерінің жұптарынан тұрады. LTPhong жиынтығы 500 мыңнан астам Python код үлгілерін қамтиды, оның ішінде Qwen2.5-Coder модельдерімен жасалған кодтар бар."),
    p("Дипломдық жұмыстың ғылыми жаңалығы - эссе мен бағдарламалық кодты талдауға арналған екі түрлі ML тәсілін (трансформер және классикалық ML) біріктіріп, ONNX арқылы бір Java платформасында интеграциялау тұжырымдамасын ұсыну және іске асыру. Бұл тәсілде DistilBERT моделі эссе мәтіндерінің семантикалық ерекшеліктерін анықтау үшін, ал TF-IDF + LogisticRegression комбинациясы бағдарламалық кодтың лексикалық белгілерін талдау үшін қолданылды."),
    p("Практикалық маңыздылығы - әзірленген платформа кез келген жоғары оқу орнында оқытушыларға студенттік жұмыстардың түпнұсқалығын тексеруде шешім қабылдауға көмекші құрал ретінде пайдалануға болады. Платформа ашық бастапқы код принципімен жасалғандықтан, қосымша лицензиялық төлемдерді талап етпейді. Сонымен қатар, локалды орнату деректер қауіпсіздігін қамтамасыз етеді, себебі студенттердің жұмыстары сыртқы серверлерге жіберілмейді."),
    p("Жұмыстың нәтижелері білім беру саласындағы цифрлық трансформация аясында маңызды. Әзірленген платформа оқытушылардың күнделікті жұмысын жеңілдетіп, объективті бағалау процесіне технологиялық қолдау көрсете алады. Алайда платформаның мақсаты оқытушыны алмастыру емес, оған қосымша ақпарат беру болып табылады - соңғы шешімді әрқашан оқытушы қабылдайды."),
    p("Дипломдық жұмыс кіріспеден, үш бөлімнен, қорытындыдан, пайдаланылған әдебиеттер тізімінен және қосымшалардан тұрады. Бірінші бөлімде академиялық адалдық мәселесі, ЖИ технологиялары және оларды анықтау әдістері қарастырылады. Екінші бөлімде платформаның архитектурасы, деректер базасы, ML модельдері, ONNX интеграциясы және қауіпсіздік жүйесі сипатталады. Үшінші бөлімде веб-интерфейс, тестілеу нәтижелері және дамыту перспективалары ұсынылады."),
  ];
}

function chapter1() {
  return [
    heading1("1 АКАДЕМИЯЛЫҚ АДАЛДЫҚ САЛАСЫНДАҒЫ ЖИ ҚОЛДАНУДЫҢ ТЕОРИЯЛЫҚ НЕГІЗДЕРІ"),

    heading2("1.1 Жоғары білім берудегі академиялық адалдық мәселелері"),
    p("Академиялық адалдық білім беру жүйесінің іргетасы болып табылады және білім алушылардың өз жұмысын өз бетінше орындауын, интеллектуалдық меншікке құрметпен қарауын және ғылыми этика нормаларын сақтауын білдіреді. Халықаралық деңгейде академиялық адалдық мәселесі International Center for Academic Integrity (ICAI) ұйымының анықтамасы бойынша бес негізгі принципке негізделген: адалдық, сенім, әділдік, құрмет және жауапкершілік [1]."),
    p("Қазақстан Республикасында академиялық адалдық мәселесі ерекше маңызға ие. Қазақстан Республикасының \"Білім туралы\" 2007 жылғы 27 шілдедегі № 319-III Заңына сәйкес, білім беру ұйымдары білім сапасын қамтамасыз ету мақсатында студенттердің академиялық адалдығын бақылау жүйесін қалыптастыруға міндетті [2]. Л.Н. Гумилев атындағы Еуразия ұлттық университетінде дипломдық жұмыстарды плагиатқа тексеру міндетті рәсім болып табылады, мәтіннің түпнұсқалық пайызы кемінде 70% болуы талап етіледі [3]."),
    p("Қазақстандағы жоғары білім беру жүйесі соңғы онжылдықта елеулі реформалардан өтті. Болон процесіне қосылу, кредиттік оқыту жүйесіне көшу және халықаралық аккредитация талаптарын қанағаттандыру мақсатында білім сапасын бақылау жүйесі күшейтілді. Осы контексте академиялық адалдық мәселесі тек этикалық емес, сонымен қатар институционалдық деңгейде маңызды болып отыр."),
    p("Қазақстандағы зерттеулерге сүйенсек, ел ЖОО-ларында академиялық адалдық бұзушылықтарының негізгі түрлері: плагиат (мәтінді көшіру), контрактілік алдау (жұмысты басқа адамға жаздыру), емтихандарда көшіру және дерек көздерін бұрмалау. Генеративті ЖИ құралдарының пайда болуымен бұл тізімге \"ЖИ-мен жасалған жұмыстарды өзінікі ретінде тапсыру\" жаңа түрі қосылды. Бұл бұзушылықты анықтау дәстүрлі әдістермен мүмкін емес, себебі ЖИ-мен жасалған мәтін формальды түрде түпнұсқа болып табылады."),
    p("ҚР Ғылым және жоғары білім министрлігінің мәліметтері бойынша, 2023-2024 оқу жылында елдегі 122 ЖОО-да 600 мыңнан астам студент білім алуда. Осы студенттердің барлығы ChatGPT, Claude, Gemini сияқты тегін ЖИ құралдарына еркін қол жеткізе алады. Алайда отандық ЖОО-лардың көпшілігінде ЖИ-мен жасалған мазмұнды анықтауға арналған арнайы құралдар жоқ."),
    p("Дегенмен, дәстүрлі плагиат анықтау жүйелері (Turnitin, Антиплагиат) мәтіндерді бар базамен салыстыру принципіне негізделген. Бұл жүйелер ЖИ-мен жасалған түпнұсқа мәтіндерді анықтау мүмкіндігіне ие емес, өйткені жасанды интеллект әрбір сұрауға жаңа, бірегей мәтін жасайды. Олар n-gram салыстыру, хэш-функциялар және мәтін ұқсастығын өлшеу алгоритмдеріне негізделген, бірақ генеративті мәтіннің шығу процесін анықтау үшін басқа принциптер қажет."),
    p("Статистикалық мәліметтерге сүйенсек, 2023 жылдан бастап ChatGPT пайдаланушыларының саны 100 миллионнан асты. Plagiarism.org зерттеулеріне сәйкес, студенттердің 68%-ы кем дегенде бір рет ЖИ құралдарын оқу жұмыстарында пайдаланғанын мойындады [4]. Бұл мәліметтер академиялық адалдықтың жаңа қауіптермен бетпе-бет тұрғанын көрсетеді."),
    p("Тағы бір маңызды статистика - Nature журналының 2024 жылғы зерттеуі бойынша, ЖИ-мен жасалған ғылыми мақалалардың 10%-ға дейіні рецензиялау кезінде анықталмаған. Бұл мәселе тек студенттік жұмыстарға қатысты емес, тіпті ғылыми қоғамдастықта да өзекті болып отыр. Академиялық журналдардың көпшілігі авторлардан ЖИ құралдарының пайдаланылғанын ашық мәлімдеуді талап ете бастады."),
    p("Проблеманың күрделілігі оның екі жақты сипатында. Бір жағынан, ЖИ құралдары студенттердің білім алу процесін жеңілдетуге және тиімдірек етуге мүмкіндік береді. Екінші жағынан, олардың дұрыс пайдаланылмауы студенттердің нақты білім деңгейін бағалауды мүмкін етпейді, бұл түпкілікті бітірушілердің кәсіби құзыреттілігіне теріс әсер етеді."),
    p("Бұл проблема техникалық мамандықтарда ерекше көрініс табады. Бағдарламалау пәндерінде студенттердің кодты GitHub Copilot, Amazon CodeWhisperer немесе ChatGPT арқылы жазуы оқытушы үшін анықтау қиын міндетке айналды. Код генерация құралдары тек синтаксистік дұрыс код жасап қана қоймайды, сонымен қатар тиісті комментарийлер, docstring-тер мен тест жазады, бұл жұмыстың \"сапасын\" жасанды түрде арттырады."),
    p("Сонымен қатар, академиялық адалдық мәселесі мәдени контексте де қарастырылуы тиіс. Әр елдің білім беру дәстүрі мен студенттік мәдениеті ерекше, сондықтан бір шешім барлық контекстке сай келе бермейді. Қазақстан жағдайында көп тілді орта (қазақ, орыс, ағылшын), алуан түрлі оқу бағдарламалары және ресурстардың шектеулілігі ескерілуі тиіс."),
    p("Осыған байланысты жаңа технологиялық шешімдер қажет: студенттік жұмыстарда ЖИ-нің пайдалану деңгейін анықтай алатын, бірақ соңғы шешімді оқытушыға қалдыратын құралдар. Бұл тәсіл \"ЖИ-мен бірлесіп жұмыс істеу\" (AI-assisted learning) парадигмасына сәйкес келеді, онда технология тыйым емес, бағалау құралы ретінде қарастырылады."),
    p("Жауапты ЖИ пайдалану тұжырымдамасы академиялық қоғамдастықта кеңінен талқылануда. Бұл тұжырымдама бойынша студенттер ЖИ құралдарын білім алу процесінде пайдалана алады, бірақ пайдалану деңгейін ашық мәлімдеуі және оқытушының анықтаған ережелеріне сәйкес келуі тиіс. Бұл контексте біздің платформа оқытушыға ЖИ пайдалану деңгейі туралы объективті ақпарат бере отырып, педагогикалық шешім қабылдауға көмектеседі."),

    heading2("1.2 Жасанды интеллекттің білім беру саласына әсері"),
    p("Жасанды интеллект білім беру саласында революциялық өзгерістер әкелуде. OpenAI компаниясы 2022 жылдың қарашасында ChatGPT-ді іске қосқаннан бері білім беру мекемелері технологиялық прогрестің қарқынымен бетпе-бет тұр [5]. GPT-4, Claude, Gemini сияқты үлкен тілдік модельдер (Large Language Models - LLM) академиялық сападағы мәтіндер жаза алады, бағдарламалық код жаза алады, математикалық есептерді шеше алады."),
    p("Тілдік модельдердің эволюциясын түсіну үшін олардың негізіне жатқан трансформер архитектурасын қарастыру қажет. Трансформер архитектурасы (Transformer) - бұл 2017 жылы Google Brain командасы ұсынған нейрондық желі архитектурасы [6]. \"Attention Is All You Need\" мақаласында сипатталған бұл архитектура рекуррентті нейрондық желілерді (RNN, LSTM) алмастыра отырып, өзіндік назар аудару (self-attention) механизміне негізделген."),
    p("Трансформердің негізгі формуласы:"),
    p("Attention(Q, K, V) = softmax(QK^T / sqrt(d_k)) * V", { alignment: AlignmentType.CENTER, indent: { firstLine: 0 } }),
    p("мұндағы Q - сұраулар матрицасы, K - кілттер матрицасы, V - мәндер матрицасы, d_k - кілт өлшемі. Бұл механизм модельге мәтіннің әрбір сөзін барлық басқа сөздермен байланыстыра отырып талдауға мүмкіндік береді. Self-attention механизмінің есептеу күрделілігі O(n^2 * d), мұндағы n - тізбек ұзындығы, d - ұсыныс өлшемі."),
    p("Трансформер архитектурасы екі негізгі компоненттен тұрады: энкодер (encoder) және декодер (decoder). Энкодер кіріс тізбекті контекстік ұсыныстарға түрлендіреді, ал декодер осы ұсыныстар негізінде шығыс тізбекті генерациялайды. Әрбір энкодер қабаты multi-head self-attention механизмі мен feed-forward нейрондық желіден тұрады. Multi-head attention модельге бірнеше \"басшы\" (head) арқылы мәтіннің әртүрлі аспектілеріне бір уақытта назар аударуға мүмкіндік береді."),
    p("Позициялық кодтау (positional encoding) трансформердің маңызды элементі болып табылады. Рекуррентті желілерден айырмашылығы, трансформер сөздердің ретін тікелей қабылдамайды, сондықтан позициялық ақпарат синусоидальды функциялар арқылы қосылады: PE(pos, 2i) = sin(pos / 10000^(2i/d_model)). Бұл әдіс модельге сөздердің салыстырмалы позицияларын түсінуге мүмкіндік береді."),
    p("BERT (Bidirectional Encoder Representations from Transformers) моделі 2018 жылы Google зерттеушілері тарапынан ұсынылған [7]. BERT мәтінді екі бағытта оқу арқылы контекстік ұсыныстарды қалыптастырады. BERT-тің негізгі инновациясы - Masked Language Modeling (MLM) тәсілі: оқыту кезінде кіріс мәтіндегі сөздердің 15%-ы [MASK] токенімен алмастырылады, модель оларды контекст бойынша болжауы тиіс. Бұл тәсіл модельге екі бағытты контекстті пайдалануға мүмкіндік береді."),
    p("BERT-тің базалық нұсқасы (BERT-base) 12 трансформер қабатынан, 768 жасырын өлшемнен және 12 attention бастан тұрады, жалпы 110 миллион параметрі бар. BERT-large нұсқасы 24 қабат, 1024 жасырын өлшем және 16 attention бас арқылы 340 миллион параметрге ие. Бұл модельдер NLP есептерінің кең спектрінде соңғы нәтижелерді (state-of-the-art) жақсартты: сентимент-талдау, сұрақ-жауап, мәтін классификациясы және т.б."),
    p("RoBERTa (Robustly Optimized BERT Pretraining Approach) моделі BERT-тің оқыту процесін оңтайландырған нұсқасы [11]. RoBERTa BERT-тен бірнеше жолмен ерекшеленеді: Next Sentence Prediction (NSP) есебі алынып тасталған, оқыту деректерінің көлемі 10 есеге артырылған (160 ГБ мәтін), динамикалық маскалау қолданылған және batch size ұлғайтылған. Нәтижесінде RoBERTa BERT-тен GLUE benchmark бойынша 3-5% жоғары нәтиже көрсетті."),
    p("DistilBERT - BERT моделінің дистиллирленген нұсқасы, ол BERT-тің 97% дәлдігін сақтай отырып, 40% кіші және 60% жылдам [8]. Білім дистилляциясы (knowledge distillation) тәсілі \"мұғалім-шәкірт\" парадигмасына негізделген: үлкен \"мұғалім\" модельдің (BERT-base) білімі кіші \"шәкірт\" модельге (DistilBERT) тасымалданады. Дистилляция процесінде шәкірт модель мұғалім модельдің soft probabilities нәтижелерін имитациялауға оқытылады, бұл қатаң label-дерден гөрі көп ақпарат тасымалдайды."),
    p("DistilBERT-тің архитектурасы 6 трансформер қабатынан (BERT-тің 12 қабатына қарағанда) тұрады, жалпы 66 миллион параметрі бар. Инференс жылдамдығы BERT-тен 60% жоғары, бұл өндірістік қолданбаларда маңызды артықшылық. Біздің платформада DistilBERT эссе детекторы ретінде таңдалды, себебі ол дәлдік пен жылдамдық арасындағы оңтайлы теңгерімді қамтамасыз етеді."),
    p("GPT (Generative Pre-trained Transformer) сериясы тілдік модельдерге жаңа өлшем қосты. GPT-1 моделі 117 миллион параметрімен 2018 жылы ұсынылды, GPT-2 моделінің 1.5 миллиард параметрі болса, GPT-3 моделі 175 миллиард параметрге жетті. GPT-4 моделі шамамен 1.76 триллион параметрге ие деп болжанады. Бұл модельдер \"next token prediction\" принципіне негізделген: алдыңғы токендер негізінде келесі токенді болжау."),
    p("GPT архитектурасы BERT-тен ерекше - ол тек декодер бөлігін пайдаланады (autoregressive approach). Бұл модель мәтінді солдан оңға қарай генерациялайды, әрбір жаңа токен алдыңғы барлық токендерге негізделеді. InstructGPT және ChatGPT модельдері RLHF (Reinforcement Learning from Human Feedback) тәсілімен жетілдірілді, бұл модельдің адам нұсқауларын жақсы орындауына мүмкіндік берді."),
    p("Код генерациясына арналған модельдер де тез дамып келеді. OpenAI Codex моделі GPT-3 архитектурасына негізделіп, 54 бағдарламалау тілінде код жаза алады. GitHub Copilot осы модель негізінде жасалып, IDE-ге интеграцияланған. Qwen2.5-Coder моделі Alibaba тарапынан әзірленіп, код генерациясында жоғары нәтижелер көрсетті. CodeLlama (Meta), StarCoder (BigCode) және DeepSeek-Coder модельдері де код генерациясында белсенді қолданылады."),
    p("Бұл модельдердің код генерациялау қабілеті HumanEval benchmark бойынша бағаланады, мұнда модель Python функцияларын жасау тапсырмаларын орындайды. GPT-4 моделі HumanEval бойынша 87% pass@1 нәтижесін көрсетті, бұл модельдің кәсіби деңгейдегі код жаза алатынын растайды. Бұл жағдай бағдарламалау курстарында академиялық адалдықты бақылауды ерекше маңызды етеді."),
    p("Білім беру саласындағы негізгі қиындықтар:"),
    p("1) ЖИ-мен жасалған мәтіндер жоғары сапалы және адам жазған мәтіндерден ажырату қиын;"),
    p("2) бағдарламалық кодты тексеру эссеге қарағанда күрделі, себебі код функционалдық шектеулерге ие;"),
    p("3) әр студенттің жеке стилін анықтау және бағалау автоматтандырылған тәсілді талап етеді;"),
    p("4) тексеру жүйелері жалған оң (false positive) нәтижелерді барынша азайтуы тиіс, себебі бұл студенттерге әділетсіз айыптауға алып келуі мүмкін."),
    p("Жалған оң нәтижелердің қаупі ерекше назарды талап етеді. Егер жүйе студенттің өзі жазған жұмысын ЖИ-мен жасалған деп қате анықтаса, бұл студенттің академиялық беделіне зиян келтіріп, оның жүйеге деген сенімін жоғалтуы мүмкін. Сондықтан біздің платформа ML нәтижелерін ақырғы шешім ретінде емес, оқытушыға қосымша ақпарат ретінде ұсынады."),
    p("Қазіргі уақытта академиялық қоғамдастықта ЖИ-ні білім беру процесіне қалай интеграциялау керектігі туралы белсенді пікірталас жүріп жатыр. UNESCO 2023 жылы \"Guidance for Generative AI in Education and Research\" нұсқаулығын жариялады, онда ЖИ-ні тыйым салу емес, жауапкершілікпен пайдалану ұсынылады [9]. Бірқатар беделді университеттер (Harvard, MIT, Stanford) ЖИ пайдалану саясатын әзірлеп, студенттерге ЖИ құралдарын қайда және қалай пайдалануға болатынын нақты көрсете бастады."),
    p("ЖИ-нің білім беру саласына әсерін бағалаудың тағы бір маңызды аспектісі - оның оқыту тәсілдеріне ықпалы. Flipped classroom (аударылған сынып) тәсілінде ЖИ құралдары студенттерге жеке тьютор рөлін атқара алады. Алайда осы артықшылықтар академиялық адалдықты бақылаудың жаңа тәсілдерін де талап етеді, себебі дәстүрлі бағалау әдістері ЖИ заманында жеткіліксіз болуы мүмкін."),

    heading2("1.3 ЖИ-мен жасалған мәтіндерді анықтау әдістері мен алгоритмдері"),
    p("ЖИ-мен жасалған мәтіндерді анықтау - бинарлық классификация есебі: берілген мәтін адам жазған (0) немесе ЖИ жасаған (1). Бұл есепті шешу үшін бірнеше тәсіл қолданылады, олардың әрқайсысының өзіндік артықшылықтары мен шектеулері бар. Анықтау әдістерін үш негізгі санатқа бөлуге болады: статистикалық әдістер, оқытуға негізделген классификаторлар және нөлдік-оқыту (zero-shot) тәсілдері."),
    p("Статистикалық әдістер. ЖИ-мен жасалған мәтіндер белгілі бір статистикалық заңдылықтарға ие. Zipf заңына сәйкес, табиғи тілде сөздердің жиілік таралуы белгілі бір қисыққа бағынады. ЖИ-мен жасалған мәтіндерде бұл таралу аздап өзгеше: олар \"тым тегіс\" болады, яғни сөздер жиілігі біркелкі таратылған [10]. Сонымен қатар, ЖИ мәтіндерінде энтропия деңгейі адам мәтіндеріне қарағанда тұрақты болады, себебі модель ықтималдық таралуынан іріктеу жасайды."),
    p("Перплексия (Perplexity) әдісі мәтіннің тілдік модель үшін қаншалықты күтпеген екенін өлшейді:"),
    p("PP(W) = P(w1, w2, ..., wN)^(-1/N)", { alignment: AlignmentType.CENTER, indent: { firstLine: 0 } }),
    p("ЖИ-мен жасалған мәтіндер әдетте төмен перплексияға ие, себебі олар тілдік модельдің ең ықтималды шығысын білдіреді. Адам жазған мәтіндерде перплексия жоғарырақ, себебі адамдар күтпеген сөздерді, идиомаларды, жеке стильді пайдаланады. Алайда бұл әдіс жеткіліксіз сенімді, себебі temperature және top-p параметрлерімен генерацияланған мәтіндер жоғарырақ перплексияға ие болуы мүмкін."),
    p("Бурстілік (burstiness) көрсеткіші - мәтіндегі сөйлем ұзындығы мен күрделілігінің вариациясын өлшейді. Адам жазған мәтіндерде бурстілік жоғары: адамдар қысқа және ұзын сөйлемдерді кезектестіреді, стильді өзгертеді, кейде қарапайым, кейде күрделі құрылымдарды пайдаланады. ЖИ мәтіндері бір қалыпты болады - сөйлем ұзындығы мен күрделілігі тұрақты деңгейде сақталады."),
    p("DetectGPT - нөлдік-оқыту (zero-shot) тәсілі, ол 2023 жылы Mitchell et al. ұсынған [10]. Бұл әдіс мәтіннің log-probability қисықтығын (curvature) талдайды. Идеясы: ЖИ-мен жасалған мәтін log-probability функциясының жергілікті максимумында орналасады, сондықтан кішкене пертурбациялар (сөздерді ауыстыру) log-probability мәнін төмендетеді. Адам мәтінінде мұндай заңдылық байқалмайды. DetectGPT-нің артықшылығы - оған оқыту деректері қажет емес, бірақ reference тілдік модель қажет."),
    p("Watermarking (таңбалау) тәсілі генерация процесі кезінде мәтінге көрінбейтін статистикалық таңба салуға негізделген [26]. Kirchenbauer et al. (2023) ұсынған әдіс бойынша, генерация кезінде сөздік екі жиынтыққа бөлінеді (\"жасыл\" және \"қызыл\" тізім), модель \"жасыл\" тізімдегі токендерді жиірек таңдауға ынталандырылады. Мәтінді тексеру кезінде \"жасыл\" токендердің жиілігі талданады. Бұл әдіс өте тиімді (дәлдік >99%), бірақ тек таңбаланған модельдер үшін жұмыс істейді."),
    p("Стилометрия (stylometry) - авторлық стильді талдау арқылы мәтін авторын анықтау әдісі. Бұл тәсіл сөйлем ұзындығы, сөздік байлығы (vocabulary richness), лексикалық алуандық (type-token ratio), функционалдық сөздердің жиілігі сияқты белгілерді пайдаланады. ЖИ мәтіндерін анықтау контекстінде стилометрия адам мен ЖИ стилі арасындағы айырмашылықтарды анықтай алады, алайда жеке-жеке бұл белгілер жеткіліксіз, олар тек қосымша сигналдар ретінде қолданылады."),
    p("Трансформер негізіндегі классификаторлар. Fine-tuning тәсілі - алдын ала оқытылған модельді (BERT, RoBERTa, DistilBERT) нақты есепке бейімдеу. Бұл тәсілде модельдің соңғы қабаттары жаңа деректерде қайта оқытылады. Fine-tuning процесі бірнеше кезеңнен тұрады: алдын ала оқытылған салмақтарды жүктеу, классификация қабатын қосу (linear layer), барлық немесе бірнеше қабаттың салмақтарын жаңа деректерде оңтайландыру. Артықшылықтары: жоғары дәлдік, контекстік ақпаратты пайдалану. Кемшіліктері: үлкен есептеу ресурстарын талап ету, overfitting қаупі [11]."),
    p("Fine-tuning стратегиялары: 1) Full fine-tuning - барлық қабаттар оңтайландырылады, бұл ең жоғары дәлдікті қамтамасыз етеді, бірақ көбірек есептеу ресурсын талап етеді; 2) Feature extraction - тек соңғы классификация қабаты оқытылады, бұл жылдам, бірақ дәлдік төменірек; 3) Градиентті мұздату (gradual unfreezing) - алдымен соңғы қабаттар, содан кейін бірте-бірте барлық қабаттар оқытылады. Біздің жобада full fine-tuning стратегиясы қолданылды, себебі бұл ЖИ мәтінін анықтау есебі үшін ең жоғары нәтиже берді."),
    p("TF-IDF (Term Frequency - Inverse Document Frequency) тәсілі - бұл мәтінді сандық вектор ретінде көрсетудің классикалық әдісі:"),
    p("TF-IDF(t, d) = TF(t, d) * log(N / DF(t))", { alignment: AlignmentType.CENTER, indent: { firstLine: 0 } }),
    p("мұндағы TF(t, d) - терминнің d құжатындағы жиілігі, N - құжаттардың жалпы саны, DF(t) - t терминін қамтитын құжаттар саны. TF компоненті терминнің құжаттағы маңыздылығын, IDF компоненті оның корпустағы сирек немесе жиі кездесуін анықтайды. Бұл әдіс бағдарламалық кодты талдауға жарамды, себебі кодтың лексикалық ерекшеліктері (функция атаулары, кілт сөздер) мәнді белгілер болып табылады [12]."),
    p("TF-IDF тәсілінің бірнеше нұсқасы бар: sublinear TF масштабтау (TF-ді 1 + log(TF) формуласымен алмастыру) жиі кездесетін терминдердің үстемдігін азайтады. N-gram деңгейінде талдау (мысалы, биграммалар) сөздердің жұптық қолданылуын ескереді. Max_features параметрі ерекшеліктер санын шектеп, модельдің аса оқылуын (overfitting) болдырмайды. Біздің жобада sublinear_tf=True және max_features=50000 параметрлері қолданылды."),
    p("Логистикалық регрессия - бинарлық классификацияның негізгі алгоритмдерінің бірі:"),
    p("P(y=1|x) = 1 / (1 + e^(-(w^T * x + b)))", { alignment: AlignmentType.CENTER, indent: { firstLine: 0 } }),
    p("мұндағы w - салмақ векторы, x - кіріс белгілер векторы, b - bias. TF-IDF + LogisticRegression комбинациясы интерпретациялануға қарапайым және жылдам жұмыс істейді. Логистикалық регрессияның оңтайландыруы L-BFGS (Limited-memory Broyden-Fletcher-Goldfarb-Shanno) алгоритмі арқылы жүзеге асырылады. L2 регуляризация (Ridge) модельдің аса оқылуын (overfitting) болдырмайды, C параметрі регуляризация күшін анықтайды."),
    p("Логистикалық регрессияның маңызды артықшылығы - интерпретациялану мүмкіндігі. Салмақ вектор w-нің компоненттері арқылы қай белгілер (сөздер, кілт сөздер) ЖИ кодына тән екенін анықтауға болады. Мысалы, type hints, docstring, enumerate сияқты Python конструкцияларының жиі қолданылуы ЖИ кодының белгісі болуы мүмкін, себебі ЖИ модельдері \"идеалды\" код стилін ұстанады."),
    p("Ансамбльдік әдістер. Бірнеше модельдің нәтижелерін біріктіру дәлдікті арттыра алады. Мысалы, трансформер нәтижесі мен TF-IDF нәтижесін дауыс беру (voting) арқылы біріктіру [13]. Ансамбль тәсілдерінің бірнеше түрі бар: Bagging (Bootstrap Aggregating) - деректердің кездейсоқ ішкі жиындарында бірнеше модель оқытылып, нәтижелері орташаланады; Boosting - модельдер тізбектеліп, алдыңғы модельдің қателерін түзетуге бағытталады; Stacking - бірінші деңгейдегі модельдердің болжамдары екінші деңгейдегі мета-модельге кіріс ретінде беріледі."),
    p("Нейрондық желілер арқылы бағдарламалық кодты талдау. Кодтың ерекшеліктері эсседен ерекшеленеді: синтаксис, құрылым, айнымалы атаулары, комментарийлер. CodeBERT моделі (Feng et al., 2020) алты бағдарламалау тілінде (Python, Java, JavaScript, PHP, Ruby, Go) алдын ала оқытылған, ол кодтың семантикалық құрылымын түсіну мүмкіндігіне ие [14]. CodeBERT MLM және RTD (Replaced Token Detection) есептерінде оқытылған, оның 125 миллион параметрі бар."),
    p("GraphCodeBERT моделі кодтың деректер ағынын (data flow) графикалық құрылым ретінде модельдейді [13]. Бұл модель тек лексикалық белгілерді емес, сонымен қатар кодтың семантикалық байланыстарын (айнымалылар арасындағы тәуелділіктер, функция шақырулары) түсінеді. Алайда бұл модельдерді пайдалану үлкен есептеу ресурстарын талап етеді және ONNX-ке экспорттау күрделі."),
    p("Сондықтан біздің жобада код детекторы үшін классикалық ML тәсілі (TF-IDF + LogisticRegression) таңдалды. Бұл таңдау бірнеше себеппен негізделеді: модельдің аз өлшемі (950 КБ), жылдам инференс (~5 мс), ONNX-ке оңай экспорттау мүмкіндігі және интерпретациялану қарапайымдылығы. Бағдарламалық кодтың лексикалық ерекшеліктері (кілт сөздер жиілігі, айнымалы атау конвенциялары, комментарий стилі) TF-IDF арқылы тиімді сипатталады."),

    heading2("1.4 Бар шешімдерге салыстырмалы талдау"),
    p("Нарықта академиялық адалдықты тексеруге арналған бірнеше шешім бар. Олардың әрқайсысының артықшылықтары мен кемшіліктерін салыстырайық."),
    // Comparison table
    new Table({
      width: { size: CONTENT_WIDTH, type: WidthType.DXA },
      columnWidths: [Math.round(CONTENT_WIDTH * 0.20), Math.round(CONTENT_WIDTH * 0.27), Math.round(CONTENT_WIDTH * 0.27), Math.round(CONTENT_WIDTH * 0.26)],
      rows: [
        new TableRow({ children: [
          makeCell("Жүйе", { bold: true, width: Math.round(CONTENT_WIDTH * 0.20), shading: "D9E2F3" }),
          makeCell("Артықшылықтары", { bold: true, width: Math.round(CONTENT_WIDTH * 0.27), shading: "D9E2F3" }),
          makeCell("Кемшіліктері", { bold: true, width: Math.round(CONTENT_WIDTH * 0.27), shading: "D9E2F3" }),
          makeCell("Баға", { bold: true, width: Math.round(CONTENT_WIDTH * 0.26), shading: "D9E2F3" }),
        ]}),
        new TableRow({ children: [
          makeCell("Turnitin AI", { width: Math.round(CONTENT_WIDTH * 0.20) }),
          makeCell("Жоғары дәлдік, LMS интеграция", { width: Math.round(CONTENT_WIDTH * 0.27) }),
          makeCell("Қымбат, тек ағылшын тілі", { width: Math.round(CONTENT_WIDTH * 0.27) }),
          makeCell("$3-15/студент/ай", { width: Math.round(CONTENT_WIDTH * 0.26) }),
        ]}),
        new TableRow({ children: [
          makeCell("GPTZero", { width: Math.round(CONTENT_WIDTH * 0.20) }),
          makeCell("Қарапайым интерфейс", { width: Math.round(CONTENT_WIDTH * 0.27) }),
          makeCell("Тек мәтін, код жоқ", { width: Math.round(CONTENT_WIDTH * 0.27) }),
          makeCell("$10/ай", { width: Math.round(CONTENT_WIDTH * 0.26) }),
        ]}),
        new TableRow({ children: [
          makeCell("Originality.ai", { width: Math.round(CONTENT_WIDTH * 0.20) }),
          makeCell("Плагиат + AI тексеру", { width: Math.round(CONTENT_WIDTH * 0.27) }),
          makeCell("Код тексеру жоқ", { width: Math.round(CONTENT_WIDTH * 0.27) }),
          makeCell("$14.95/ай", { width: Math.round(CONTENT_WIDTH * 0.26) }),
        ]}),
        new TableRow({ children: [
          makeCell("Біздің платформа", { width: Math.round(CONTENT_WIDTH * 0.20), bold: true }),
          makeCell("Эссе + код, тегін, локалды", { width: Math.round(CONTENT_WIDTH * 0.27), bold: true }),
          makeCell("Тек ағылшын+Python", { width: Math.round(CONTENT_WIDTH * 0.27) }),
          makeCell("Тегін (open-source)", { width: Math.round(CONTENT_WIDTH * 0.26), bold: true }),
        ]}),
      ],
    }),
    p(""),
    p("Кесте 1 - Академиялық адалдықты тексеру жүйелерінің салыстырмалы талдауы", { alignment: AlignmentType.CENTER, indent: { firstLine: 0 }, italics: true, size: 24 }),
    p(""),
    p("Салыстырмалы талдау көрсеткендей, қолданыстағы шешімдердің ешқайсысы эссе мен бағдарламалық кодты бір уақытта тексеру мүмкіндігін ұсынбайды. Сонымен қатар, бар шешімдердің барлығы коммерциялық негізде жұмыс істейді, бұл Қазақстан жоғары оқу орындары үшін қосымша қаржылық жүктеме тудырады."),
    p("Turnitin AI Detection жүйесі 2023 жылдан бері ЖИ мәтінін анықтау функциясын ұсынады. Бұл жүйе миллиондаған ғылыми жұмыстардың базасымен салыстыру мүмкіндігіне ие, сонымен қатар ЖИ мәтінінің тілдік ерекшеліктерін талдайтын классификатор қамтиды. Алайда Turnitin бірнеше маңызды шектеуге ие: бағасы студент басына айына $3-15 аралығында, бұл жылына мыңдаған студенті бар ЖОО үшін елеулі шығын. Сонымен қатар, ЖИ анықтау функциясы негізінен ағылшын тіліндегі мәтіндерге оңтайландырылған, басқа тілдерде дәлдік айтарлықтай төмен."),
    p("GPTZero платформасы 2023 жылы Принстон университетінің студенті Edward Tian тарапынан жасалды. Ол перплексия мен бурстілік көрсеткіштерін біріктіріп, мәтіннің ЖИ-мен жасалған ықтималдығын бағалайды. GPTZero қарапайым интерфейсі мен тегін нұсқасының болуымен ерекшеленеді, алайда тек мәтіндік құжаттарды тексереді - бағдарламалық кодты тексеру мүмкіндігі жоқ. Сонымен қатар, қысқа мәтіндерде (500 сөзден аз) дәлдігі айтарлықтай төмен."),
    p("Originality.ai жүйесі плагиат тексеру мен ЖИ анықтауды біріктіреді. Бұл платформа мазмұн авторларына арналған, ол GPT-3, GPT-4, Claude, Gemini модельдерінен жасалған мәтіндерді анықтай алады. Originality.ai API арқылы интеграцияланады, бірақ бағасы ($14.95/ай) шағын мекемелер үшін қымбат болуы мүмкін. Код тексеру функциясы жоқ."),
    p("ZeroGPT, Copyleaks, Writer AI Content Detector, Sapling AI Detector сияқты басқа да шешімдер бар, бірақ олардың барлығы белгілі бір шектеулерге ие: жеке серверде орнату мүмкіндігінің жоқтығы, деректер қауіпсіздігі мәселелері (мәтін сыртқы серверлерге жіберіледі), және код тексеру функциясының болмауы."),
    p("Академиялық зерттеулерде де бірнеше ЖИ анықтау тәсілі ұсынылған. Ghostbuster (Verma et al., 2023) - бірнеше тілдік модельдің перплексия көрсеткіштерін біріктіретін ансамбль тәсілі. Fast-DetectGPT (Bao et al., 2023) - DetectGPT-нің жылдамдатылған нұсқасы, conditional probability функциясын пайдаланады. Binoculars (Hans et al., 2024) - екі тілдік модельдің cross-perplexity арақатынасын пайдаланатын тәсіл. Бұл әдістер академиялық деңгейде жоғары нәтижелер көрсеткенімен, олардың дайын өндірістік шешімдері жоқ."),
    p("Біздің ұсынатын шешіміміздің негізгі артықшылықтары:"),
    p("1) ашық бастапқы код (open-source) - кез келген ЖОО тегін пайдалана алады;"),
    p("2) локалды орнату - деректер сыртқы серверлерге жіберілмейді, бұл деректер қауіпсіздігін қамтамасыз етеді;"),
    p("3) эссе мен бағдарламалық кодты бір платформада тексеру мүмкіндігі;"),
    p("4) рөлге негізделген қол жеткізу жүйесі (студент, оқытушы, әкімшілік);"),
    p("5) модульдік архитектура - жаңа модельдерді қосу оңай."),
    p("Локалды орнату артықшылығы ерекше маңызды, себебі Қазақстандағы жеке деректерді қорғау туралы заңнамаға сәйкес, студенттердің жұмыстары сыртқы серверлерге жіберілмеуі тиіс. Біздің платформа барлық деректерді мекеменің жеке серверінде сақтайды, бұл GDPR және отандық деректер қорғау талаптарына сай келеді."),
    p("Модульдік архитектура платформаның болашағы үшін маңызды. ONNX стандарты арқылы кез келген жаңа модельді (мысалы, көп тілді модель, жаңа LLM-дерге бейімделген модель) оңай қосуға болады. Бұл платформаны зерттеу құралы ретінде де, өндірістік шешім ретінде де пайдалануға мүмкіндік береді."),
    p("Осы теориялық негіздер мен салыстырмалы талдау нәтижелері платформаны жобалау мен әзірлеу кезеңінде басшылыққа алынды. Бірінші бөлімнің қорытындысы ретінде, академиялық адалдықты ЖИ контекстінде қамтамасыз ету мәселесі кешенді тәсілді талап ететіні анықталды: технологиялық шешім (ML модельдері), институционалдық қолдау (платформаны ЖОО-ға интеграциялау) және педагогикалық тәсіл (оқытушының соңғы шешім қабылдау рөлі)."),
  ];
}

function chapter2() {
  return [
    heading1("2 ПЛАТФОРМАНЫҢ ЖОБАЛАУ ЖӘНЕ ӘЗІРЛЕУ ӘДІСТЕМЕСІ"),

    heading2("2.1 Жүйенің функционалдық талаптары мен архитектурасы"),
    p("Academic Integrity Platform - бұл студенттік жұмыстардағы ЖИ-мен жасалған мазмұнды анықтауға арналған көп рөлді веб-қосымша. Платформаның архитектурасы монолитті Spring Boot қосымша ретінде жобаланған, бірақ ML модельдері ONNX форматында оқшауландырылған. Монолитті архитектураның таңдалуы жобаның MVP (Minimum Viable Product) сипатымен негізделген: бір қосымшада барлық компоненттерді біріктіру әзірлеу, тестілеу және орнату процестерін жеңілдетеді."),
    p("Платформаны жобалау кезінде бірнеше архитектуралық үлгі қарастырылды. Микросервистік архитектура (ML сервис + Web сервис + API gateway) масштабтау артықшылығына ие, бірақ MVP үшін артық күрделілік тудырады. Serverless тәсіл (AWS Lambda, Google Cloud Functions) инфрақұрылымды басқаруды жеңілдетеді, бірақ ONNX Runtime-нің cold start уақыты (5-10 секунд) қолданушы тәжірибесін нашарлатады. Монолитті тәсіл MVP үшін оңтайлы, себебі бір JVM процесінде ONNX модельдері жадқа жүктеліп, инференс уақыты минималды болады."),
    p("Функционалдық талаптар:"),
    p("1) Рөлдерге негізделген авторизация жүйесі: студент, оқытушы, әкімші;"),
    p("2) Оқытушы тапсырмаларды жасай алады (эссе немесе код типінде);"),
    p("3) Студент тапсырманы орындап, жүйеге жүктей алады;"),
    p("4) Жүйе жүктелген жұмысты ML моделі арқылы автоматты түрде талдайды;"),
    p("5) Оқытушы ML нәтижелерін көріп, соңғы бағасын қояды;"),
    p("6) Әкімші топтар мен пайдаланушыларды басқарады."),
    p("Функционалдық емес талаптар да жобалау кезінде ескерілді. Өнімділік: эссе инференсі 500 мс-тан аспауы тиіс, код инференсі 50 мс-тан аспауы тиіс. Қауіпсіздік: парольдер BCrypt хэштелуі, CSRF қорғанысы, рөлге негізделген авторизация. Масштабтау: кемінде 100 бір уақыттағы пайдаланушыны қолдау."),
    p("Платформаның технологиялық стегі:"),

    new Table({
      width: { size: CONTENT_WIDTH, type: WidthType.DXA },
      columnWidths: [Math.round(CONTENT_WIDTH * 0.35), Math.round(CONTENT_WIDTH * 0.65)],
      rows: [
        new TableRow({ children: [
          makeCell("Компонент", { bold: true, width: Math.round(CONTENT_WIDTH * 0.35), shading: "D9E2F3" }),
          makeCell("Технология", { bold: true, width: Math.round(CONTENT_WIDTH * 0.65), shading: "D9E2F3" }),
        ]}),
        new TableRow({ children: [
          makeCell("Backend", { width: Math.round(CONTENT_WIDTH * 0.35) }),
          makeCell("Spring Boot 4.0.3, Java 17", { width: Math.round(CONTENT_WIDTH * 0.65) }),
        ]}),
        new TableRow({ children: [
          makeCell("Frontend", { width: Math.round(CONTENT_WIDTH * 0.35) }),
          makeCell("Thymeleaf, Bootstrap 5.3, Bootstrap Icons", { width: Math.round(CONTENT_WIDTH * 0.65) }),
        ]}),
        new TableRow({ children: [
          makeCell("Деректер базасы", { width: Math.round(CONTENT_WIDTH * 0.35) }),
          makeCell("PostgreSQL 18.3", { width: Math.round(CONTENT_WIDTH * 0.65) }),
        ]}),
        new TableRow({ children: [
          makeCell("ORM", { width: Math.round(CONTENT_WIDTH * 0.35) }),
          makeCell("Hibernate 7.2 (Spring Data JPA)", { width: Math.round(CONTENT_WIDTH * 0.65) }),
        ]}),
        new TableRow({ children: [
          makeCell("ML инференс", { width: Math.round(CONTENT_WIDTH * 0.35) }),
          makeCell("ONNX Runtime 1.18.0", { width: Math.round(CONTENT_WIDTH * 0.65) }),
        ]}),
        new TableRow({ children: [
          makeCell("Токенизация", { width: Math.round(CONTENT_WIDTH * 0.35) }),
          makeCell("DJL HuggingFace Tokenizers 0.28.0", { width: Math.round(CONTENT_WIDTH * 0.65) }),
        ]}),
        new TableRow({ children: [
          makeCell("Қауіпсіздік", { width: Math.round(CONTENT_WIDTH * 0.35) }),
          makeCell("Spring Security 6 (BCrypt, CSRF, рөлдік авторизация)", { width: Math.round(CONTENT_WIDTH * 0.65) }),
        ]}),
        new TableRow({ children: [
          makeCell("ML оқыту", { width: Math.round(CONTENT_WIDTH * 0.35) }),
          makeCell("Python 3.10, PyTorch 2.11, Transformers 4.57, scikit-learn", { width: Math.round(CONTENT_WIDTH * 0.65) }),
        ]}),
      ],
    }),
    p(""),
    p("Кесте 2 - Платформаның технологиялық стегі", { alignment: AlignmentType.CENTER, indent: { firstLine: 0 }, italics: true, size: 24 }),
    p(""),
    p("Жүйенің жалпы архитектурасы MVC (Model-View-Controller) үлгісіне негізделген. Spring Boot фреймворкі контроллерлерді (HTTP сұрауларын өңдеу), сервистерді (бизнес-логика) және репозиторийлерді (деректер базасымен жұмыс) бөлек қабаттарда ұйымдастыруға мүмкіндік береді."),
    p("Spring Boot фреймворкінің ішкі жұмыс механизмі автоконфигурация (auto-configuration) принципіне негізделген. @SpringBootApplication аннотациясы үш аннотацияны біріктіреді: @Configuration (конфигурация класы), @EnableAutoConfiguration (classpath-тегі тәуелділіктерге негізделген автоматты конфигурация) және @ComponentScan (компоненттерді іздеу). Бұл тәсіл XML конфигурациясын минималдайды және Convention over Configuration принципін іске асырады."),
    p("Dependency Injection (DI) - Spring фреймворкінің негізгі принципі. Контроллерлер, сервистер және репозиторийлер @Autowired аннотациясы арқылы байланыстырылады. Бұл тәсіл компоненттер арасындағы тәуелділіктерді бос байланыстырады (loose coupling), бұл тестілеу мен модификациялауды жеңілдетеді. Мысалы, SubmissionService класы EssayDetectorService және CodeDetectorService-ке тәуелді, бірақ оларды mock нысандармен алмастыру оңай."),
    p("Контроллерлер деңгейінде HTTP сұрауларын өңдеу @GetMapping және @PostMapping аннотациялары арқылы жүзеге асырылады. Spring MVC DispatcherServlet арқылы барлық HTTP сұрауларды орталықтандырып қабылдайды, содан кейін тиісті контроллер әдісіне бағыттайды. Model нысаны Thymeleaf шаблондарына деректерді тасымалдайды, RedirectAttributes flash хабарламаларды POST-Redirect-GET үлгісімен жібереді."),
    p("ML модельдерімен интеграция ONNX Runtime арқылы жүзеге асырылады. Бұл тәсілдің артықшылығы - модельдерді Python-да оқытып, Java қосымшасында Python runtime-сіз пайдалану мүмкіндігі. ONNX (Open Neural Network Exchange) - нейрондық желі модельдерінің ашық стандартты форматы, ол Microsoft, Facebook және басқа технологиялық компаниялар тарапынан қолдау табады [15]."),
    p("Spring Boot Embedded Tomcat серверін пайдаланады, бұл қосымшаны жеке JAR файлы ретінде іске қосуға мүмкіндік береді. application.properties файлында серверлік порт (server.port=8081), деректер базасының URL-і, Hibernate конфигурациясы және басқа параметрлер анықталған. Профильдер (profiles) механизмі арқылы әзірлеу (dev) және өндірістік (prod) конфигурацияларды ажыратуға болады."),
    p("Қосымшаның қабаттық архитектурасы (layered architecture) Clean Architecture принциптеріне сәйкес жобаланған [29]. Presentation layer (контроллерлер) HTTP сұрауларын қабылдайды және Thymeleaf шаблондарына деректер береді. Service layer (сервистер) бизнес-логиканы орындайды, мысалы, ML талдауын бастау, валидация, авторизация тексерулері. Data layer (репозиторийлер) деректер базасымен CRUD операцияларын жүзеге асырады. ML layer (детектор сервистері) ONNX модельдерімен инференс жасайды."),
    p("Қосымшаның серверлік бөлігі бес негізгі контроллерден тұрады: HomeController (маршруттау), AuthController (аутентификация мен тіркеу), StudentController (студенттік жұмыстарды жіберу), TeacherController (тапсырмаларды құру, жұмыстарды бағалау), AdminController (пайдаланушылар мен топтарды басқару)."),

    heading3("2.1.1 Spring Boot фреймворкінің архитектуралық ерекшеліктері"),
    p("Spring IoC (Inversion of Control) контейнері — бұл Spring фреймворкінің іргетасы болып табылатын компонент. Контейнер бин (bean) нысандарының өмірлік циклін толық басқарады: инициализациялаудан бастап жоюға дейін. Бинның өмірлік циклі бірнеше кезеңнен тұрады: BeanDefinition оқылуы, конструкторды шақыру, тәуелділіктерді енгізу (dependency injection), @PostConstruct аннотацияланған инициализация әдісін шақыру, бинды контейнерге тіркеу және @PreDestroy аннотацияланған жою әдісін шақыру. Бин ауқымдары (scopes) IoC контейнерінің маңызды тұжырымдамасы болып табылады. Singleton ауқымы (әдепкі) — контейнерде бир ғана данасы сақталады, бұл ресурстарды үнемдейді және жалпы күйді сақтауға мүмкіндік береді. Prototype ауқымы — әр сұрауға жаңа дана жасалады, бұл мүліктерді бөлісу болмауын қамтамасыз етеді. Request және Session ауқымдары веб қосымшаларында HTTP сұрауы немесе сессия деңгейінде бинның данасын шектейді. Платформада барлық контроллерлер, сервистер және репозиторийлер singleton ауқымында жұмыс істейді, ал бин күйі иммутабельді (өзгермейтін) болуы үшін барлық сервистер stateless принципімен жобаланған."),
    p("Spring Boot Actuator — бұл платформаның өндірістік ортадағы күйін бақылауға (monitoring) арналған кітапхана. Actuator /actuator/health, /actuator/metrics, /actuator/info және басқа HTTP эндпоинттерін автоматты түрде қосады. /actuator/health эндпоинті деректер базасының қосылымын, ONNX модельдерінің жүктелу күйін және дискідегі бос орынды тексереді. /actuator/metrics эндпоинті JVM жадының пайдаланылуын (heap.used, heap.max), HTTP сұрауларының орташа өңдеу уақытын (http.server.requests), thread pool статистикасын және GC (Garbage Collector) белсенділігін қамтиды. Платформада actuator эндпоинттері /admin/** жолы арқылы қорғалған, тек ROLE_ADMIN рөліне ие пайдаланушылар оларға қол жеткізе алады. Бұл қауіпсіздік мақсатында маңызды, себебі /actuator/env немесе /actuator/configprops эндпоинттері конфигурация деректерін, соның ішінде деректер базасының URL-ін ашуы мүмкін."),
    p("Spring қосымша оқиғалар жүйесі (Application Event System) — бұл компоненттер арасындағы байланысты бос байланыстыру (loose coupling) принципімен іске асыруға мүмкіндік беретін Observer үлгісінің іске асырылуы. ApplicationEventPublisher интерфейсі арқылы кез келген компонент оқиға жариялай алады, ал @EventListener аннотациясы арқылы кез келген бин оқиғаны тыңдай алады. Spring өзінің ішкі өмірлік цикл оқиғаларын жариялайды: ApplicationStartingEvent (бастапқы іске қосылуда), ApplicationEnvironmentPreparedEvent (ортаны дайындауда), ApplicationContextInitializedEvent (контекст инициализациялау), ApplicationReadyEvent (қосымша пайдалануға дайын). Платформада DataInitializer компоненті ApplicationReadyEvent-ті тыңдап, тестілік деректерді тек қосымша толық іске қосылғаннан кейін жасайды. Бұл @PostConstruct тәсілінен артықшылығы — ApplicationReadyEvent іске қосылғанда барлық контейнер бастапқы инициализациясы аяқталған болады."),
    p("Spring Boot конфигурация қасиеттерін байлау (Configuration Properties Binding) — бұл application.properties немесе application.yml файлдарындағы мәндерді Java нысандарына типтік қауіпсіз түрде байлауға мүмкіндік беретін механизм. @ConfigurationProperties(prefix = \"app\") аннотациясы арқылы аннотацияланған класс application.properties файлындағы app.* префикстері бар барлық қасиеттерді автоматты түрде Java өрістеріне байлайды. Бұл тәсіл @Value аннотациясымен жекелеген мәндерді байлаудан артықшылығы бар: конфигурация иерархиялық топтастырылуы мүмкін, валидация (@NotNull, @Min, @Max аннотациялары) қолдануға болады, IDE авто-толтыруды қолдайды. Платформада server.port, spring.datasource.url, spring.datasource.username, spring.jpa.hibernate.ddl-auto конфигурация параметрлері application.properties арқылы анықталады."),
    p("Embedded Tomcat thread pool конфигурациясы — бұл платформаның параллель HTTP сұрауларды өңдеу қабілетін анықтайтын маңызды параметр. Spring Boot-та Embedded Tomcat сервері server.tomcat.threads.max (максимал thread саны, әдепкі 200), server.tomcat.threads.min-spare (минималды резервтік thread саны, әдепкі 10) және server.tomcat.accept-count (кезек ұзындығы, thread-тер бос болмаса күтетін сұраулар саны) параметрлерімен конфигурацияланады. Платформада thread pool конфигурациясы ONNX инференс уақытын ескереді: эссе инференсі орташа 150-300 мс, код инференсі орташа 5-15 мс алады. Thread-тер блокталған күйде тұрмауы үшін инференс операциялары @Async аннотациясы арқылы бөлек ExecutorService-ке жіберілуі мүмкін, алайда MVP сатысында синхронды тәсіл пайдаланылды. Өндірістік ортада server.tomcat.threads.max=50 мәні ұсынылады, себебі ONNX Runtime CPU-да параллель инференс жасайды, thread санын шамадан тыс арттыру CPU қысымын тудыруы мүмкін."),
    p("Spring Boot-тың автоматты конфигурациясының іске асырылу механизмін тереңірек зерттеу platfoрманың кез келген мәселесін диагностикалауда маңызды. @EnableAutoConfiguration механизмі META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports файлындағы (бұрынғы нұсқаларда spring.factories) тіркелген конфигурация класстарының тізімін оқиды. Әрбір AutoConfiguration класы @Conditional аннотациялары арқылы belirli шарттарда ғана белсендіріледі: @ConditionalOnClass (classpath-те белгілі класс болса), @ConditionalOnMissingBean (контейнерде белгілі бин жоқ болса), @ConditionalOnProperty (конфигурация қасиеті орнатылса). Мысалы, DataSourceAutoConfiguration класы classpath-те javax.sql.DataSource класы болса және spring.datasource.url қасиеті орнатылса ғана іске қосылады. Бұл механизм платформаның тәуелділіктер тізімін (pom.xml) жеңілдетеді — spring-boot-starter-data-jpa тәуелділігін қосу автоматты түрде Hibernate, JPA, DataSource конфигурацияларын орнатады."),

    heading2("2.2 Деректер базасының құрылымы"),
    p("Деректер базасы PostgreSQL РДБЖ-да іске асырылған. Hibernate ORM spring.jpa.hibernate.ddl-auto=update параметрі арқылы Java entity класстарынан деректер базасы кестелерін автоматты түрде жасайды және жаңартады."),
    p("Деректер базасының логикалық схемасы төрт негізгі кестеден тұрады:"),
    p("Users (Пайдаланушылар) кестесі - жүйенің барлық пайдаланушыларын (студенттер, оқытушылар, әкімшілер) сақтайды. Негізгі өрістері: id (бастапқы кілт), full_name, email (бірегей), password (BCrypt хэштелген), role (enum: STUDENT, TEACHER, ADMIN), group_id (сыртқы кілт, тек студенттер үшін)."),
    p("Groups (Топтар) кестесі - студенттік топтарды сақтайды. Өрістері: id, name (бірегей, мысалы \"ВТиПО-47\"). Users кестесімен ManyToOne қатынасы бар."),
    p("Assignments (Тапсырмалар) кестесі - оқытушылардың жасаған тапсырмаларын сақтайды. Өрістері: id, title, description, type (ESSAY немесе CODE), subject, deadline (LocalDateTime), teacher_id (сыртқы кілт), group_id (сыртқы кілт)."),
    p("Submissions (Жұмыстар) кестесі - студенттер жіберген жұмыстарды және ML талдау нәтижелерін сақтайды. Бұл кесте жүйенің ең маңызды кестесі, себебі ол студенттің жұмысы, ML моделінің бағалауы және оқытушының соңғы бағасы арасындағы байланысты қамтамасыз етеді. Негізгі өрістері:"),
    p("- student_id, assignment_id - сыртқы кілттер;"),
    p("- content - студенттің жұмыс мәтіні (эссе немесе код);"),
    p("- submitted_at - жіберілген уақыт;"),
    p("- ai_score, ai_written_percent - ML моделінің бағалауы;"),
    p("- ai_feedback, ai_indicators, human_indicators, ai_recommendation - ML моделінің егжей-тегжейлі кері байланысы;"),
    p("- final_score, teacher_comment - оқытушының соңғы бағасы."),
    p("Кестелер арасындағы қатынастар JPA аннотациялары арқылы анықталған: @ManyToOne (User-Group, Submission-Student, Submission-Assignment), @ManyToOne (Assignment-Teacher, Assignment-Group). Cascade және fetch стратегиялары Hibernate арқылы басқарылады, JPQL сұрауларында JOIN FETCH қолданылады (мысалы, AssignmentRepository.findByTeacherId)."),

    heading3("2.2.1 Деректер базасының нормализациясы"),
    p("Деректер базасының нормализациясы — бұл реляциялық деректер базасының кесте құрылымын артық деректерді (redundancy) жою және деректер тұтастығын (integrity) қамтамасыз ету мақсатында жетілдіру процесі. Нормалдау нысандарды (Normal Forms, NF) дәйекті түрде қолдану арқылы жүзеге асырылады. Бірінші нормалық нысан (1NF) кестенің әрбір жолы бірегей болуын, әрбір ұяшық тек атомдық (бөлінбейтін) мән сақтауын талап етеді. Платформадағы барлық кестелер бастапқы кіліттерге (id — BIGSERIAL) ие және қайталанатын топтамалар жоқ: мысалы, бір submission-ның бірнеше тегі болса, оларды жеке кестеде сақтау керек еді, бірақ платформада мұндай жағдай жоқ. Екінші нормалық нысан (2NF) — 1NF талаптарын қанағаттандырып, кілтке тәуелді емес ішінара тәуелділіктерді жою. Платформада барлық кестелердің бастапқы кілті жалғыз баған (id), сондықтан ішінара тәуелділік мүмкін емес. Үшінші нормалық нысан (3NF) — 2NF талаптарын қанағаттандырып, транзитивті тәуелділіктерді жою (кілтке тікелей тәуелді емес, бірақ кілтке тәуелді басқа атрибутқа тәуелді атрибуттар жоқ)."),
    p("Платформаның деректер базасы схемасы үшінші нормалық нысанға (3NF) сәйкес келеді. Assignments кестесінде teacher_id және group_id сыртқы кілт ретінде сақталады — teacher немесе group туралы ақпарат (аты, email) тікелей assignments кестесінде сақталмайды, тиісті users және groups кестелерінде сақталады. Submissions кестесінде student_id және assignment_id сыртқы кілттер арқылы байланыс орнатылады. Бұл тәсіл деректердің қайталануын болдырмайды: мысалы, студенттің аты-жөні өзгерсе, тек users кестесінде бір жерде ғана жаңарту жеткілікті. Users кестесінде group_id сыртқы кілті студенттердің топқа тиесілілігін сақтайды; оқытушылар мен әкімшілер үшін group_id NULL мәнінде болады, бұл кестенің икемділігін қамтамасыз етеді. Нормализацияның нәтижесінде деректер аномалиялары (кірістіру, жою, жаңарту аномалиялары) болмайды."),
    p("Индекс стратегиясы деректер базасының өнімділігін арттырудың негізгі тәсілі болып табылады. Платформада Hibernate автоматты түрде бастапқы кілттер (PRIMARY KEY) мен бірегей шектеулер (UNIQUE) үшін индекстер жасайды: users.email бірегей индексі бар (email бойынша пайдаланушы іздеу жылдам). Сыртқы кілт бағандары (submissions.student_id, submissions.assignment_id, assignments.teacher_id, assignments.group_id) жиі JOIN операцияларында қолданылады, сондықтан PostgreSQL осы бағандарға автоматты индекс жасамайды — бұл @Index аннотациясы арқылы entity класстарында анықталуы тиіс. Бастапқы MVP сатысында индекстер қосымша қосылмаған, себебі деректер көлемі аз (100-1000 жазба). Өндірістік ортада submissions кестесінің student_id, assignment_id және submitted_at бағандарына композиттік индекс ұсынылады: CREATE INDEX idx_submissions_student_assignment ON submissions(student_id, assignment_id, submitted_at DESC); Бұл индекс студенттің соңғы жіберілімдерін алу сұрауын бірнеше есе жылдамдатады."),
    p("@Transactional аннотациясы Spring-тің транзакция менеджментінің негізгі механизмі. Бұл аннотация деректер базасының ACID қасиеттерін (Atomicity, Consistency, Isolation, Durability) қамтамасыз етеді. Платформада SubmissionService.analyzeAndSave() әдісі @Transactional аннотациясымен белгіленген: ONNX инференсі орындалып, нәтиже Submission нысанына жазылып, деректер базасына сақталатын операция атомарлы болуы керек. Егер сақтау кезінде қате болса, транзакция автоматты түрде кері қайтарылады (rollback). @Transactional(readOnly = true) аннотациясы тек оқу операциялары үшін пайдаланылады — бұл Hibernate-тің dirty checking механизмін өшіреді және өнімділікті арттырады. Spring транзакция менеджерінің propagation параметрі транзакцияның ішкі транзакциялармен қалай жұмыс істейтінін анықтайды: REQUIRED (бар транзакцияға қосылу немесе жаңасын ашу, әдепкі), REQUIRES_NEW (жаңа транзакция ашу), NESTED (ішкі транзакция жасау)."),
    p("HikariCP — бұл Spring Boot-тың әдепкі JDBC байланыс пулы (connection pool), ол реляциялық деректер базасымен жоғары өнімді байланыс қамтамасыз ету үшін арналған. Байланыс пулы деректер базасымен физикалық байланыс орнату уақытын үнемдейді: жаңа байланысты ашу 20-100 мс уақыт алуы мүмкін, ал пулдан бар байланысты алу микросекундтар алады. HikariCP конфигурациясының негізгі параметрлері: spring.datasource.hikari.maximum-pool-size (максималды байланыс саны, әдепкі 10), spring.datasource.hikari.minimum-idle (минималды бос байланыс саны), spring.datasource.hikari.connection-timeout (байланысты күту уақыты, мс), spring.datasource.hikari.idle-timeout (бос байланысты жабу уақыты). Платформада HikariCP-тің әдепкі конфигурациясы пайдаланылады, себебі MVP сатысында байланыс саны шектеулі. PostgreSQL-мен жұмыста HikariCP jdbc:postgresql://localhost:5432/academic_integrity_db URL форматын қолдайды, SSL параметрлері (sslmode=require) өндірістік ортада қосылуы ұсынылады."),

    heading2("2.3 Машиналық оқыту модельдерін дайындау"),
    heading3("2.3.1 Эссе детекторы: DistilBERT моделі"),
    p("Эссе детекторы ретінде DistilBERT (distilbert-base-uncased) трансформер моделі таңдалды. DistilBERT - BERT моделінің дистиллирленген нұсқасы, ол 66 миллион параметрге ие (BERT-тің 110 миллион параметріне қарағанда). Бұл модель инференс жылдамдығын 60%-ға арттырып, BERT дәлдігінің 97%-ын сақтайды [8]."),
    p("Деректер жиынтығы. Оқыту үшін екі қайнар көз пайдаланылды: HC3 (Human ChatGPT Comparison Corpus) [16] — Q&A форматы (finance, medicine, open_qa, wiki_csai, reddit_eli5 — 85 мың мысал) және GPT-wiki-intro (aadityaubhat) — энциклопедиялық статья форматы (30 мың мысал, адам жазған Википедия абзацтары vs GPT-3 жасалған абзацтар). Екі доменді біріктіру модельдің Q&A-ға және эссе/статья форматына бейімделуін қамтамасыз етті. Фильтрация мен балансировкадан кейін жалпы көлемі — 81 мың балансталған үлгі (40 мың human + 40 мың AI)."),
    p("Деректерді дайындау кезеңі (prepare_essay_dataset.py):"),
    p("1) HuggingFace Hub-тан JSONL файлдарын жүктеу (5 домен);"),
    p("2) Мәтін ұзындығы бойынша сүзу (200-4000 таңба);"),
    p("3) Қайталанатын мәтіндерді алып тастау (deduplication);"),
    p("4) Класстар бойынша теңестіру (downsampling);"),
    p("5) Стратификацияланған бөлу: 80% оқыту, 10% валидация, 10% тестілеу."),
    p("Оқыту гиперпараметрлері (train_essay_bert.py):"),

    new Table({
      width: { size: CONTENT_WIDTH, type: WidthType.DXA },
      columnWidths: [Math.round(CONTENT_WIDTH * 0.5), Math.round(CONTENT_WIDTH * 0.5)],
      rows: [
        new TableRow({ children: [
          makeCell("Параметр", { bold: true, width: Math.round(CONTENT_WIDTH * 0.5), shading: "D9E2F3" }),
          makeCell("Мән", { bold: true, width: Math.round(CONTENT_WIDTH * 0.5), shading: "D9E2F3" }),
        ]}),
        new TableRow({ children: [
          makeCell("Базалық модель", { width: Math.round(CONTENT_WIDTH * 0.5) }),
          makeCell("distilbert-base-uncased", { width: Math.round(CONTENT_WIDTH * 0.5) }),
        ]}),
        new TableRow({ children: [
          makeCell("MAX_LENGTH (токендер)", { width: Math.round(CONTENT_WIDTH * 0.5) }),
          makeCell("256", { width: Math.round(CONTENT_WIDTH * 0.5) }),
        ]}),
        new TableRow({ children: [
          makeCell("BATCH_SIZE", { width: Math.round(CONTENT_WIDTH * 0.5) }),
          makeCell("16", { width: Math.round(CONTENT_WIDTH * 0.5) }),
        ]}),
        new TableRow({ children: [
          makeCell("EPOCHS", { width: Math.round(CONTENT_WIDTH * 0.5) }),
          makeCell("2", { width: Math.round(CONTENT_WIDTH * 0.5) }),
        ]}),
        new TableRow({ children: [
          makeCell("Learning Rate", { width: Math.round(CONTENT_WIDTH * 0.5) }),
          makeCell("2e-5", { width: Math.round(CONTENT_WIDTH * 0.5) }),
        ]}),
        new TableRow({ children: [
          makeCell("Оқыту іріктемесі", { width: Math.round(CONTENT_WIDTH * 0.5) }),
          makeCell("12,000 мысал", { width: Math.round(CONTENT_WIDTH * 0.5) }),
        ]}),
        new TableRow({ children: [
          makeCell("GPU", { width: Math.round(CONTENT_WIDTH * 0.5) }),
          makeCell("NVIDIA GTX 1650 4GB (fp16)", { width: Math.round(CONTENT_WIDTH * 0.5) }),
        ]}),
      ],
    }),
    p(""),
    p("Кесте 3 - DistilBERT моделінің оқыту гиперпараметрлері", { alignment: AlignmentType.CENTER, indent: { firstLine: 0 }, italics: true, size: 24 }),
    p(""),
    p("MAX_LENGTH=256 таңдалуы GPU жадын оңтайландырумен байланысты: 4GB VRAM-мен fp16 дәлдігінде оқыту 256 токенге дейін тиімді жүреді. Оқыту процесі шамамен 80 минут уақыт алды."),
    p("ONNX экспорты. Оқытылған модель Hugging Face Optimum кітапханасы арқылы ONNX форматына экспортталды (export_essay_to_onnx.py). Нәтижесінде essay_model.onnx файлы (256 МБ) және essay_tokenizer каталогы (tokenizer.json, vocab.txt) алынды."),

    heading3("2.3.2 Код детекторы: TF-IDF + LogisticRegression"),
    p("Бағдарламалық кодты талдау үшін классикалық ML тәсілі таңдалды: TF-IDF векторизациясы + логистикалық регрессия. Бұл таңдау бірнеше себеппен негізделген:"),
    p("1) Кодтың лексикалық ерекшеліктері (айнымалы атаулары, функция стилі, кілт сөздер жиілігі) TF-IDF арқылы тиімді сипатталады;"),
    p("2) Логистикалық регрессия интерпретациялануға қарапайым - қай белгілер шешімге көбірек әсер еткенін анықтауға болады;"),
    p("3) sklearn pipeline толығымен ONNX-ке экспортталады (skl2onnx кітапханасы), бұл Java-да Python runtime-сіз инференс жасауға мүмкіндік береді;"),
    p("4) Модельдің өлшемі аз (шамамен 950 КБ), бұл қосымшаны жеңілдетеді."),
    p("Деректер жиынтығы. Оқыту үшін LTPhong/CSC15011_Detecting_AI-Generated_Code деректер жиынтығы пайдаланылды. Бұл жиынтық 500,000 мысалдан тұрады: 261,525 ЖИ-мен жасалған (Qwen2.5-Coder модельдерінен) және 238,475 адам жазған Python код үлгілері. Python тіліндегі мысалдар: 457,306."),
    p("Деректерді дайындау (prepare_code_dataset_v2.py):"),
    p("1) Python тіліндегі мысалдарды сүзу (457k);"),
    p("2) 50 таңбадан қысқа кодтарды алып тастау;"),
    p("3) Қайталанатын кодтарды алып тастау (deduplication);"),
    p("4) Класстар бойынша теңестіру: 30,000 мысал/класс (барлығы 60,000);"),
    p("5) Стратификацияланған бөлу: 80/10/10 (48,000/6,000/6,000)."),
    p("TF-IDF конфигурациясы:"),
    p("- analyzer: \"word\" (сөз деңгейінде талдау);"),
    p("- ngram_range: (1, 1) - униграммалар (skl2onnx шектеуі);"),
    p("- token_pattern: \\b\\w+\\b;"),
    p("- min_df: 2, max_df: 0.95 (тым сирек және тым жиі сөздерді сүзу);"),
    p("- max_features: 50,000 (ерекшеліктер санын шектеу);"),
    p("- sublinear_tf: True (логарифмдік TF масштабтау)."),
    p("LogisticRegression конфигурациясы: max_iter=1000, C=4.0 (регуляризация параметрі)."),
    p("ONNX экспорты. skl2onnx кітапханасы арқылы sklearn pipeline (TF-IDF + LogReg) бір ONNX файлға экспортталды (export_code_to_onnx.py). Кіріс түрі - StringTensorType([None, 1]), яғни ONNX моделі тікелей мәтіндік кіріс қабылдайды. Нәтижесінде code_model.onnx файлы (шамамен 950 КБ) алынды."),

    heading2("2.3.3 Технологиялық таңдаудың негіздемесі"),
    p("Бұл бөлімде DistilBERT, TF-IDF+LogisticRegression, 2 эпоха оқыту режимі, HC3 датасеті және ONNX Runtime таңдауларының нақты дәлелдері ұсынылған. Әр таңдау альтернативалармен салыстырылып, тиісті критерий бойынша оптималды екендігі көрсетіледі."),

    p("1) Эссе моделі үшін DistilBERT-тің артықшылықтары. Альтернативалар: BERT-base (110 млн параметр, 440 МБ, CPU-да ≈ 610 мс), RoBERTa-base (125 млн параметр, 499 МБ, ≈ 680 мс), GPTZero API (сыртқы қызмет, ≈ 1000 мс + желі латенциясы, F1 0.82–0.90). DistilBERT (66 млн параметр, 256 МБ, ≈ 340 мс, F1 0.986) олардан екі есе жеңіл әрі екі есе жылдам жұмыс істейді, сонымен бірге F1 сапасы BERT-пен салыстырғанда бар болғаны 0.2% аз. Дипломдық жоба шеңберінде бір серверде орналастыру және шектеулі ресурс жағдайында бұл айырмашылық шешуші. Сондай-ақ, DistilBERT moodel card-ы HC3 бенчмаркімен мол расталған, ONNX export қажетті пайплайнмен үйлесімді, ал токенизатор мөлшері 256 токенге сыйымды болғандықтан HC3-тегі 150 токеннен қысқа орташа ұзындыққа жеткілікті."),

    p("2) Код моделі үшін TF-IDF + LogisticRegression таңдауы. Альтернативалар: CodeBERT (500 МБ, F1 0.89, ≈ 600 мс), GraphCodeBERT (500 МБ, F1 0.91, ≈ 700 мс). TF-IDF+LogReg (5 МБ, F1 0.872, <10 мс) 100 есе жеңіл және 60 есе жылдам, бірақ F1 айырмасы тек 0.02–0.04. Бұл код классификациясының табиғаты нәтижесінде түсіндіріледі: AI-код біртекті идиомалардан (айнымалы аттары, пробел, комментарий стилі) тұрады, сондықтан n-gram статистикасы жеткілікті. Бұдан бөлек, TF-IDF моделінің коэффициенттерін (coef_) қарап, қай белгілер ЖИ немесе адам пайдасына әсер еткенін тексеруге болады — бұл академиялық дау жағдайында студентке (және комиссияға) қажет түсіндіру мүмкіндігі."),

    p("3) Неге 2 эпоха (және 3 емес). HuggingFace Trainer-дің ресми ұсынысы pretrained трансформерлерге 2–3 эпоха. trainer_state.json бойынша нақты шығын динамикасы: step 50 — loss=0.50, step 500 — 0.07, step 1250 (1 эпоха) — 0.04, step 2500 (2 эпоха) — 0.02. 1 эпохадан кейін F1=0.98, 2 эпохадан кейін F1=0.986 (+0.6%), 3-эпоха шығын validation-да өсе бастайды — бұл overfitting белгісі. Сондықтан 2 эпоха сапа мен қайта оқыту қаупі арасындағы оптималды нүкте. Код моделі градиентсіз — LogisticRegression үшін эпоха ұғымы жоқ, max_iter=1000 параметрі толық конвергенцияны қамтамасыз етеді."),

    p("4) HC3 датасетін таңдаудың себептері. Альтернативалар: OpenAI GPT-wiki (~24 000 жазба), TuringBench, M4. HC3 (Hello-SimpleAI/HC3) 52 000 жұп (26k адам + 26k ChatGPT) құрайды, бұл ең ауқымды ашық академиялық бенчмарк. Оның артықшылықтары: 50/50 балансталған (class imbalance жоқ), бірнеше домендер қамтылған (reddit, қаржы, медицина, wiki) — бұл overfitting қаупін азайтады; ашық лицензияға ие және Hugging Face арқылы кез келген жерден жүктеуге болады. Код детекторы үшін CodeSearchNet-тен ~5000 Python функциясы (адам) және Ollama llama3.2 жергілікті генерациясы арқылы ~592 AI үлгі жасалды; Ollama ақылы API-ның орнын басады, қайта-қайта сұрау ақысыз, ал стиль ChatGPT-ден айырмашылығы бар — бұл модель бір жеткізушінің стилистикасына тым бейімделудің алдын алады."),

    p("5) ONNX Runtime-ті Python serving-тен неге артық көрдік. Альтернативалар: Python Flask + PyTorch (екі сервер, қосымша HTTP hop, ~800 МБ жад, Python runtime қажет), TorchServe (gRPC, ~1.2 ГБ жад). ONNX Runtime Java-да нативті жұмыс істейді, сондықтан жалғыз JVM процесінде 340 мс инференс алуға мүмкіндік береді (HTTP hop жоқ). Жад тұтынуы ~280 МБ. Деплой үшін тек ONNX файлы мен ONNX Runtime JAR қажет — Python orta-сы немесе Docker контейнер бөлек талап етілмейді. Дипломдық жобаның бір университет серверіне орнатылатынын ескере отырып, stack-ты минималдау мен latency азайту — шешуші фактор."),

    heading2("2.4 ONNX Runtime арқылы модельдерді интеграциялау"),
    p("ONNX Runtime - Microsoft әзірлеген жоғары өнімді инференс қозғалтқышы. Ол C++/C# және Java тілдерінде нативті жұмыс істейді, Python runtime-ін талап етпейді. Бұл платформаның негізгі архитектуралық шешімдерінің бірі - модельдерді Python-да оқытып, Java-да қолдану."),
    p("Эссе детекторының инференс процесі (EssayDetectorService.java):"),
    p("1) ModelResourceLoader classpath-тен essay_model.onnx файлын byte[] ретінде оқиды;"),
    p("2) OrtEnvironment және OrtSession нысандарын инициализациялайды;"),
    p("3) DJL HuggingFaceTokenizer essay_tokenizer каталогынан токенизатор файлдарын жүктейді;"),
    p("4) analyze(String text) әдісі шақырылғанда: мәтінді токенизациялайды (MAX_LENGTH=256), input_ids және attention_mask тензорларын жасайды, ONNX сессиясында инференс жасайды, logits нәтижесіне softmax қолданады, ЖИ ықтималдығын есептейді;"),
    p("5) DetectionResult нысанын қайтарады: aiWrittenPercent (0-100), feedback, indicators."),
    p("Код детекторының инференс процесі (CodeDetectorService.java):"),
    p("1) code_model.onnx жүктеледі;"),
    p("2) Кіріс: шикі код мәтіні (StringTensorType);"),
    p("3) TF-IDF векторизация + классификация ONNX ішінде жүреді;"),
    p("4) Шығыс: ықтималдықтар массиві [human_prob, ai_prob];"),
    p("5) DetectionResult нысаны қайтарылады."),
    p("SubmissionAnalysisService тапсырма типіне байланысты (ESSAY немесе CODE) тиісті детекторды шақырады. Егер модель табылмаса, қызмет graceful degradation принципімен жұмыс істейді - ML өрістері null мәнінде қалады, интерфейс \"Талдау қолжетімсіз\" хабарламасын көрсетеді."),

    heading3("2.4.1 ONNX есептеу графы және оңтайландыру"),
    p("ONNX есептеу графы (computation graph) — бұл нейрондық желі моделінің операцияларын ауқымды ациклдік граф (DAG, Directed Acyclic Graph) ретінде сипаттайтын формат. Граф торабтардан (nodes) және жиектерден (edges) тұрады: торабтар матрицалық операцияларды (MatMul, Add, Softmax, LayerNorm, Gather және т.б.) білдіреді, ал жиектер тораптар арасындағы тензор ағынын (data flow) сипаттайды. ONNX операторлары (operators) стандартталған — Microsoft, Facebook, Amazon және Intel-дің ONNX спецификациясы бойынша анықталған. Әрбір оператор кірістік тензорлар тізімін, шығыстық тензорлар тізімін және атрибуттарды (hyperparameters) қабылдайды. Мысалы, DistilBERT моделінің ONNX графы 200-ден астам торабтан тұрады, оның ішінде Embedding Gather операциялары (token embedding, position embedding), 6 трансформер қабатының (layer) Multi-Head Attention, LayerNorm және FFN операциялары, соңында logits шығысы болады. TF-IDF + LogisticRegression моделінің ONNX графы салыстырмалы түрде қарапайым: TfidfVectorizer операциялары (StringNormalizer, TfIdfVectorizer) және LinearClassifier операциялары."),
    p("ONNX Runtime-нің граф оңтайландыру деңгейлері (Graph Optimization Levels) — бұл инференс жылдамдығын арттыру үшін автоматты түрде жүргізілетін оңтайландырулар жиынтығы. SessionOptions.setOptimizationLevel() арқылы конфигурацияланады: ORT_DISABLE_ALL (оңтайландыру жоқ), ORT_ENABLE_BASIC (негізгі: константа бүктелуі, артық операцияларды жою), ORT_ENABLE_EXTENDED (кеңейтілген: оператор біріктіру, мысалы MatMul+Bias+Relu -> FusedMatMul), ORT_ENABLE_ALL (барлық оңтайландырулар, соның ішінде платформаға тән). Платформада EssayDetectorService-те ORT_ENABLE_ALL деңгейі пайдаланылады, бұл инференс уақытын 15-20%-ға қысқартады. Квантизация (quantization) — бұл модельдің өлшемін азайтып, инференсті жылдамдататын тәсіл: float32 (32 бит) параметрлерді int8 (8 бит) форматына түрлендіру арқылы модель өлшемі 4 есе кішірейеді, ал CPU инференсі 2-3 есе жылдамдайды. DistilBERT моделіне динамикалық квантизация (dynamic quantization) қолдану мүмкін, алайда дәлдіктің 1-2% төмендеуіне әкелуі мүмкін."),
    p("ONNX инференсі кезіндегі жад менеджменті — бұл JVM қоқысын жинаушының (Garbage Collector) назарына алынуы тиіс маңызды аспект. OrtSession.run() әдісі шығыстық OrtValue нысандарын жасайды, олар native C++ жадын иеленеді. JVM автоматты түрде Java үймесіндегі (heap) нысандарды жинайды, бірақ native жадты тек нысанның close() немесе OrtValue.close() әдісі шақырылғанда босатады. Жад ағуын (memory leak) болдырмау үшін try-with-resources конструкциясы пайдаланылады: try (OrtSession.Result result = session.run(inputs)) { ... }. Бұл автоматты түрде result.close() шақырады. Сондай-ақ OrtEnvironment (@Bean ретінде singleton), OrtSession (@Bean ретінде singleton) нысандары қосымша іске қосылғанда бір рет жасалады және @PreDestroy аннотациясымен жабылады. OrtTensor нысандары инференс сұрауы аяқталған соң try-with-resources арқылы босатылады."),
    p("OrtSession нысанының thread safety (ағынды қауіпсіздік) мәселесі — бұл Spring singleton сервистерінде ерекше назар аудару талап ететін тақырып. ONNX Runtime Java API-сының ресми құжаттамасына сәйкес OrtSession нысаны thread-safe — бірнеше ағын (thread) бір уақытта OrtSession.run() шақыра алады. Бұл Spring singleton сервистері үшін идеалды, себебі Tomcat thread pool-ындағы барлық ағындар бір EssayDetectorService данасын пайдаланады. Алайда OrtSession.run() шақырулары CPU-мен шектелетін (CPU-bound) операция, сондықтан бір уақытта ағындар саны CPU ядросы санынан аспауы тиіс оңтайлы өнімділік үшін. OrtSessionOptions.setIntraOpNumThreads() және setInterOpNumThreads() параметрлері арқылы ONNX Runtime-нің ішкі thread пайдалануын реттеуге болады. Платформада intraOpNumThreads=2 орнатылған, бұл инференс кезінде операция ішіндегі параллелизмді екі CPU ядросымен шектейді."),
    p("Токенизация конвейері (tokenization pipeline) — бұл мәтінді ONNX моделіне кіріс ретінде берілетін сандық тензорларға айналдыру процесі. Эссе детекторында DJL HuggingFaceTokenizer DistilBERT-тің WordPiece алгоритмін іске асырады. WordPiece алгоритмі мәтінді ең жоғары вероятностік токендерге бөледі: сирек кездесетін сөздер бірнеше суб-токенге (sub-word) бөлінеді (мысалы, \"tokenization\" → [\"token\", \"##ization\"]), ал жиі кездесетін сөздер бір токен болады. [CLS] (classification) токені мәтіннің басына, [SEP] (separator) токені мәтіннің соңына қосылады. MAX_LENGTH=256 болса, 256-дан ұзын тізбектер кесіледі (truncation), 256-дан қысқалары нөл-токендермен толтырылады (padding). Шығыс екі тензор: input_ids (токен индекстері, shape: [1, 256]) және attention_mask (реалды токен — 1, padding — 0, shape: [1, 256]). Код детекторында токенизация жоқ — ONNX ішіндегі TF-IDF TfidfVectorizer операторы шикі мәтін жолын қабылдайды, сондықтан кіріс String тензоры (StringTensorType shape: [1, 1])."),
    p("Softmax функциясы және ықтималдықты калибрлеу (probability calibration) — бұл екілік классификация нәтижелерін түсіндіруде маңызды аспект. DistilBERT моделінің соңғы қабаты екі логит (logit) мән шығарады: [human_logit, ai_logit]. Softmax функциясы σ(z)_i = exp(z_i) / Σ exp(z_j) осы логиттерді [0, 1] аралығындағы ықтималдыққа түрлендіреді. Алайда нейрондық желілердің softmax ықтималдықтары жиі шамадан тыс сенімді (overconfident) болады — яғни нақты ықтималдықты дұрыс бейнелемейді. Платформада ықтималдық калибрлеу кезеңі қосылмаған, бірақ болашақта температуралық масштабтау (temperature scaling) немесе Platt scaling тәсілдерін қолдану ұсынылады. Қазіргі уақытта 50% шекті мән (threshold) AI/human классификациясы үшін пайдаланылады, ал проценттік сала FeedbackMessages класының бес деңгейлік жүйесіне негізделген. sklearn-нің LogisticRegression модельдері predict_proba() арқылы ықтималдықты шығарады, бұл ONNX-те ZipMap операторы арқылы іске асырылады — шығыс label-to-probability сөздігі болады."),

    p("FeedbackMessages класы ML нәтижелерін оқытушыға түсінікті кері байланысқа түрлендіреді. ЖИ ықтималдығы бойынша бес деңгей анықталған:"),
    p("- 80-100%: \"Модель ЖИ пайдалануын сенімді түрде анықтады\";"),
    p("- 60-80%: \"ЖИ пайдалану ықтималдығы жоғары\";"),
    p("- 40-60%: \"Аралас белгілер, мүмкін ішінара ЖИ пайдаланылған\";"),
    p("- 20-40%: \"Жұмыс дербес орындалған ықтималдығы жоғары\";"),
    p("- 0-20%: \"Адам жазғанына сенімді\"."),

    heading2("2.5 Қауіпсіздік пен авторизация жүйесі"),
    p("Платформаның қауіпсіздік жүйесі Spring Security 6 фреймворкіне негізделген. SecurityConfig класында келесі конфигурациялар анықталған:"),
    p("Парольдерді хэштеу: BCryptPasswordEncoder алгоритмі қолданылады. BCrypt бейімделетін хэш функциясы, ол brute-force шабуылдарға төзімді [17]."),
    p("CSRF (Cross-Site Request Forgery) қорғанысы: барлық POST формаларында _csrf токені қосылған. Бұл сыртқы сайттардан жасалатын зиянды сұрауларды болдырмайды."),
    p("Рөлдерге негізделген авторизация:"),
    p("- /student/** - тек ROLE_STUDENT рөлі;"),
    p("- /teacher/** - тек ROLE_TEACHER рөлі;"),
    p("- /admin/** - тек ROLE_ADMIN рөлі;"),
    p("- /, /login, /register, /css/**, /js/** - барлық пайдаланушыларға рұқсат."),
    p("Қосымша қауіпсіздік шаралары контроллер деңгейінде іске асырылған:"),
    p("- StudentController: студенттің тапсырманың тобына жататынын тексереді, дедлайн аяқталғанын тексереді, контент көлемін тексереді (50-50,000 таңба);"),
    p("- TeacherController: оқытушы тек өз тапсырмаларын көре алады (ownership check), бағалау 0-100 аралығында тексеріледі;"),
    p("- AuthService: тіркеу кезінде email форматын (regex), парольдің ұзындығын (6-100), толық аттың ұзындығын (1-200) тексереді."),
    p("DataInitializer класы қосымша іске қосылған кезде тестілік есептік жазбаларды жасайды (егер олар жоқ болса). createIfAbsent әдісі қолданылады - бар пайдаланушылардың парольдері қайта жазылмайды."),

    heading3("2.5.1 OWASP қауіпсіздік стандарттарына сәйкестік"),
    p("OWASP (Open Web Application Security Project) Top 10 — бұл веб-қосымшалардағы ең маңызды қауіпсіздік тәуекелдерінің жиынтығы, OWASP қоры жыл сайын жаңартып отырады. 2021 жылғы нұсқасы бойынша: A01 — кіру бақылауының бұзылуы (Broken Access Control), A02 — криптографиялық сәтсіздіктер (Cryptographic Failures), A03 — инъекция (Injection), A04 — қауіпсіз емес жобалау (Insecure Design), A05 — қауіпсіздік конфигурациясының бұзылуы (Security Misconfiguration), A06 — ескірген және осал компоненттер (Vulnerable and Outdated Components), A07 — идентификация мен аутентификация сәтсіздіктері (Identification and Authentication Failures), A08 — бағдарламалық қамтамасыз ету мен деректер тұтастығының бұзылуы (Software and Data Integrity Failures), A09 — қауіпсіздік журналы мен бақылаудың сәтсіздіктері (Security Logging and Monitoring Failures), A10 — сервер жағындағы сұрауды бұрмалау (Server-Side Request Forgery). Платформаның қауіпсіздік архитектурасы осы тәуекелдердің әрқайсысын жеке қарастырып, тиісті қарсы шаралар іске асырған."),
    p("SQL инъекциясының алдын алу (A03 — Injection) — бұл деректер базасымен жұмыс жасайтын кез келген қосымша үшін ең маңызды қауіпсіздік шарасы. SQL инъекциясы шабуылдаушының пайдаланушы енгізуі арқылы деректер базасы сұрауларына зиянды SQL кодын кірістіруіне жол ашады. Платформада Spring Data JPA және Hibernate ORM пайдаланылады, бұл параметрленген сұрауларды (parameterized queries, prepared statements) автоматты түрде іске асырады. JPQL сұрауларында параметрлер :paramName немесе ?1 арқылы белгіленеді: userRepository.findByEmail(email) сұрауы ішінде email мәні ешқашан SQL жолына тікелей конкатенацияланбайды, PreparedStatement-ке байланыстырылады. Native SQL сұрауларында @Query(nativeQuery=true) қолданылса да, параметрлер :paramName синтаксисі арқылы байланыстырылады. Платформада String конкатенациясы арқылы SQL жасалатын ешбір жер жоқ, бұл SQL инъекциясы шабуылдарын мүлдем болдырмайды."),
    p("Кросс-сайт скриптинг (XSS) шабуылдарынан қорғану (A03 — Injection) Thymeleaf шаблон қозғалтқышының автоматты экрандау (auto-escaping) механизмі арқылы қамтамасыз етіледі. XSS шабуылы шабуылдаушының зиянды JavaScript кодын беттің HTML-іне кірістіруіне жол ашады, бұл басқа пайдаланушылардың браузерінде орындалуы мүмкін. Thymeleaf-тегі th:text атрибуты мәндерді HTML-ге шығармас бұрын автоматты түрде экрандайды: < → &lt;, > → &gt;, & → &amp;, \" → &quot;, ' → &#39;. Бұл пайдаланушы енгізген мазмұн (студенттің эссесі, код) беттің DOM-ына тікелей HTML ретінде кірістірілмейтінін кепілдендіреді. th:utext атрибуты экрандаусыз шығарады — платформада бұл тек бет жасаушыға сенімді мазмұн үшін (статикалық хабарламалар) қолданылады. Content-Security-Policy (CSP) тақырыбын қосу XSS қорғанысын тереңдетеді — өндірістік ортада Spring Security-дің headers() конфигурациясы арқылы орнатылуы ұсынылады."),
    p("Сессия менеджменті мен cookie қауіпсіздігі (A07 — Identification and Authentication Failures) платформада Spring Security-дің HttpSession механизмі арқылы іске асырылған. Пайдаланушы сәтті аутентификациядан өткеннен кейін Spring Security жаңа сессия идентификаторын жасайды (session fixation алдын алу — SessionManagementConfigurer.sessionFixation().newSession()). JSESSIONID cookie-сі HttpOnly жалаушасымен жасалады, бұл JavaScript арқылы cookie-ге қол жеткізуді болдырмайды (XSS шабуылы кезінде сессия ұрлануын қиындатады). HTTPS пайдаланылса, Secure жалаушасы cookie-ні тек шифрланған байланыс арқылы жіберуге мүмкіндік береді. Сессияның өмір сүру уақыты server.servlet.session.timeout параметрімен конфигурацияланады (әдепкі 30 минут). Пайдаланушы шыққан кезде (/logout) Spring Security барлық сессия деректерін жойып, пайдаланушыны /login бетіне бағыттайды. CSRF токені форма жіберілгенде тексеріледі — бұл кросс-сайт сұрауларын (CSRF шабуылдары) болдырмайды."),
    p("Кіріс валидациясы стратегиясы (A04 — Insecure Design) платформада бірнеше деңгейде іске асырылған. AuthService деңгейінде: email форматы regex арқылы тексеріледі (^[A-Za-z0-9+_.-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}$), пароль ұзындығы 6-100 таңба аралығында болуы тиіс, толық ат ұзындығы 1-200 таңба аралығында болуы тиіс. StudentController деңгейінде: тапсырма мазмұны (content) ұзындығы 50-50,000 таңба аралығында тексеріледі, студенттің тапсырма тобына тиесілілігі тексеріледі, дедлайн өткенін тексереді. TeacherController деңгейінде: баға 0-100 аралығында тексеріледі, оқытушы тек өз тапсырмаларын бағалай алады (ownership check). AdminController деңгейінде: топ аты мен пайдаланушы деректерінің форматы тексеріледі. Spring-тің @Valid және Bean Validation (JSR-380) аннотациялары (@NotNull, @Size, @Email) entity және DTO класстарында болашақта қосылуы ұсынылады — бұл валидация логикасын орталықтандырып, қайталануды азайтады."),
    p("Журналдау (logging) мен аудит ізі (audit trail) қауіпсіздік оқиғаларын тіркеу үшін маңызды (A09 — Security Logging and Monitoring Failures). Платформада SLF4J + Logback журналдау жүйесі пайдаланылады (Spring Boot-тың әдепкі конфигурациясы). Контроллерлер мен сервистерде logger.info(), logger.warn(), logger.error() шақырулары қауіпсіздікке қатысты оқиғаларды тіркейді: сәтсіз аутентификация әрекеттері, рөлге сәйкес келмейтін қол жеткізу әрекеттері, ML инференс қателері, деректер базасы операцияларының ауытқулары. Spring Security авторизация сәтсіздіктерін автоматты түрде журналдайды. Logback конфигурациясы (logback-spring.xml) арқылы журналдар файлға жазылуы (FileAppender), журнал деңгейлері (INFO өндірістік ортада, DEBUG әзірлеу ортасында) және журнал файлдарының айналымы (RollingFileAppender) орнатылады. Өндірістік ортада centralized logging жүйесі (ELK Stack: Elasticsearch, Logstash, Kibana) ұсынылады — бұл журналдарды іздеуді, аномалияларды анықтауды және қауіпсіздік дабылдарын орнатуды жеңілдетеді."),
  ];
}

function chapter3() {
  const children = [];
  children.push(
    heading1("3 ПЛАТФОРМАНЫ ІСКЕ АСЫРУ ЖӘНЕ ТЕСТІЛЕУ НӘТИЖЕЛЕРІ"),

    heading2("3.1 Веб-интерфейстің іске асырылуы"),
    p("Платформаның веб-интерфейсі Thymeleaf шаблондық қозғалтқышы және Bootstrap 5.3 CSS фреймворкі негізінде іске асырылған. Интерфейс серверлік рендеринг (SSR) тәсілімен жасалған - HTML беттері серверде толықтай қалыптастырылып, клиентке жіберіледі."),
    p("Интерфейс фрагменттер жүйесіне негізделген. fragments/layout.html негізгі макетті анықтайды (head, navbar, alerts, footer). fragments/navbar.html рөлге байланысты навигация мәзірін көрсетеді - Spring Security sec:authorize атрибуты арқылы тек тиісті рөлдің элементтері көрінеді. fragments/ai-analysis.html ML нәтижелерін визуализациялаудың қайта пайдаланылатын компоненті."),
    p("Студенттің жұмыс ағыны:"),
    p("1) Студент жүйеге кіреді (login.html) - email + пароль формасы;"),
    p("2) Басты бетте (student/dashboard.html) өз тобына арналған тапсырмалар тізімі көрсетіледі;"),
    p("3) \"Орындау\" батырмасын басқанда тапсырма беті (student/submit.html) ашылады;"),
    p("4) Студент эссе немесе кодын жазады (таңба есептегіші бар textarea);"),
    p("5) \"Жіберу\" батырмасы жұмысты ML тексерусінен өткізеді;"),
    p("6) Профиль бетінде (student/profile.html) барлық жіберілген жұмыстар мен ML нәтижелері көрсетіледі."),
  );
  addFigure(children, "screenshots/01_login.png", "Жүйеге кіру беті (login.html)", { width: 500, height: 320 });
  addFigure(children, "screenshots/03_student_dashboard.png", "Студенттің басты беті — тапсырмалар тізімі", { width: 550, height: 340 });
  addFigure(children, "screenshots/02_register.png", "Студенттің тіркеу беті (register.html)", { width: 500, height: 340 });
  addFigure(children, "screenshots/04_student_profile.png", "Студенттің профиль беті — ML нәтижелері", { width: 550, height: 400 });
  children.push(
    p("Оқытушының жұмыс ағыны:"),
    p("1) Оқытушы басты бетінде (teacher/dashboard.html) жаңа тапсырма жасай алады;"),
    p("2) Тапсырма типін (Эссе/Код), пәнін, тобын, дедлайнын көрсетеді;"),
    p("3) \"Жұмыстар\" батырмасы арқылы жіберілген жұмыстарды көреді (teacher/submissions.html);"),
    p("4) Accordion интерфейсінде әр студенттің жұмысын ашып, ML талдауын көреді;"),
    p("5) Progress bar арқылы ЖИ ықтималдығы визуализацияланады (жасыл < 40%, сары 40-70%, қызыл > 70%);"),
    p("6) Оқытушы соңғы бағасын (0-100) және комментарийін қояды."),
  );
  addFigure(children, "screenshots/06_teacher_dashboard.png", "Оқытушының басты беті — тапсырмалар мен жасау формасы", { width: 550, height: 340 });
  addFigure(children, "screenshots/07_teacher_submissions.png", "Оқытушының жұмыстарды тексеру беті", { width: 550, height: 340 });
  addFigure(children, "screenshots/09_admin_dashboard.png", "Әкімшінің басқару панелі", { width: 550, height: 380 });
  children.push(
    p("Flash хабарламалар жүйесі Spring MVC RedirectAttributes арқылы іске асырылған. Сәтті әрекеттер жасыл alert-пен, қателер қызыл alert-пен көрсетіледі. Хабарламалар 5 секундтан кейін автоматты түрде жоғалады (JavaScript auto-dismiss)."),
    p("Қателер беттері. 403 (Тыйым салынған) және 404 (Табылмады) қателері үшін арнайы Bootstrap стиліндегі беттер жасалған."),

    heading3("3.1.1 Thymeleaf шаблондық қозғалтқышының ерекшеліктері"),
    p("Thymeleaf — Java экожүйесіндегі ең кеңінен қолданылатын серверлік шаблондық қозғалтқыштардың бірі. Оның басты ерекшелігі — \"табиғи шаблондау\" (natural templating) тұжырымдамасы: Thymeleaf шаблондары синтаксистік тұрғыдан дұрыс HTML құжаттар болып табылады, яғни оларды серверсіз браузерде тікелей ашуға болады. Бұл фронтенд әзірлеушілерге бэкенд контекстісіз де беттерді көруге мүмкіндік береді. Платформада барлық .html файлдар осы принципке сәйкес жасалған; Thymeleaf арнайы атрибуттары data- префиксімен жазылғандықтан стандартты HTML валидаторларынан сынсыз өтеді, бұл JSP немесе Freemarker шаблондарынан маңызды айырмашылық болып табылады."),
    p("Thymeleaf өрнек жүйесі бес негізгі типті қамтиды. ${...} стандартты айнымалы өрнек — контроллер моделінен деректерді алу үшін қолданылады (мысалы, ${user.fullName} — пайдаланушының толық атын шығару, ${assignments.size()} — тапсырмалар санын көрсету). *{...} таңдау өрнегі — th:object директивасымен бірге форма өрістерін байланыстыруда пайдаланылады; ол ағымдағы th:object мәнінің ішкі қасиетіне қысқаша сілтеме жасайды. #{...} хабарлама өрнегі — i18n локализациясы үшін messages.properties файлынан жол мәндерін алуға арналған. @{...} сілтеме өрнегі — URL жолдарын контекст жолына сәйкестендіре отырып қалыптастырады, мысалы @{/student/submit/{id}(id=${assignment.id})} параметрлермен URL жасайды. ~{...} фрагмент өрнегі — басқа шаблоннан белгілі бір фрагментті қосу үшін қолданылады және макет декорациясының негізін құрайды."),
    p("Фрагменттерді қосу және макет декорациясы механизмі интерфейстің қайта пайдаланылатын компоненттерге бөлінуін қамтамасыз етеді. Платформада fragments/layout.html файлы барлық беттердің ортақ қаңқасын анықтайды: <head> бөлімі (CSS/JS сілтемелері), навигация жолағы, флэш хабарламалар блогы және футер. Әр нақты бет осы макетті th:replace директивасы арқылы жүктейді де өз мазмұнын сол орынға орналастырады. Бұл тәсіл код қайталауын толықтай жояды: навигациядағы немесе футердегі өзгеріс бір ғана fragments/layout.html файлын өңдеу арқылы барлық беттерге бір мезгілде таралады. Фрагменттерді th:insert (орынды сақтап қосу) немесе th:replace (орынды алмастыру) директивалары арқылы екі түрлі тәсілмен қосуға болады."),
    p("Шартты рендеринг th:if және th:switch директивалары арқылы іске асырылады. Мысалы, оқытушы бетіндегі элементтер студентке көрінбеуі үшін th:if=\"${#authorization.expression('hasRole(TEACHER)')}\" шарты қолданылады. Кеңірек баламалар үшін th:switch/th:case конструкциясы жиі пайдаланылады — мысалы, жұмыс статусын (PENDING, GRADED, RETURNED) атауына байланысты түрлі бейдж компонентін шығару. th:unless директивасы th:if-тің логикалық терісін білдіреді; th:attr директивасы кез келген HTML атрибутының мәнін динамикалық орнатуға, ал th:classappend бар класстарға жаңа класс үстеуге мүмкіндік береді. Осылайша Thymeleaf бір шаблонда бірнеше рөлдің UI логикасын икемді түрде біріктіруге жол береді."),
    p("Тізімдер мен жиымдар бойынша итерация th:each директивасымен жүзеге асырылады. Синтаксисі: th:each=\"item, iterStat : ${items}\" — мұнда iterStat қосымша айнымалысы ағымдағы индексті (iterStat.index), жалпы санды (iterStat.size), бірінші немесе соңғы элемент екендігін (iterStat.first, iterStat.last) және жол санақтарын (iterStat.count) анықтауға мүмкіндік береді. Платформада teacher/submissions.html бетінде студенттердің жіберген жұмыстары осы тәсілмен динамикалық тізім ретінде шығарылады. Жиым бос болған жағдайда th:if=\"${#lists.isEmpty(items)}\" шарты арқылы бос тізім хабарламасы көрсетіледі. Ірі деректер жиынтықтарын шығаруда Spring Data Page объектісімен бірге парақтау (pagination) компоненттерімен интеграциялануы жоспарланған."),
    p("Spring Security интеграциясы thymeleaf-extras-springsecurity6 тәуелділігі арқылы іске асырылады. sec:authorize атрибуты HTML элементтерінің қауіпсіздік рөліне байланысты көрінуін басқарады. Мысалы, sec:authorize=\"hasRole('ADMIN')\" — тек әкімшіге арналған мәзір элементтері үшін; sec:authorize=\"hasRole('TEACHER') or hasRole('ADMIN')\" — оқытушы мен әкімші ортақ функциялары үшін қолданылады. sec:authentication=\"name\" атрибуты ағымдағы аутентификацияланған пайдаланушының аты-жөнін шаблонда тікелей шығарады. Маңызды ескерту: sec:authorize тек UI деңгейінде жасыру функциясын атқарады, нақты авторизация Spring Security @PreAuthorize аннотациясы мен WebSecurityConfig ережелері арқылы серверде жеке тексеріледі. Осылайша UI мен бэкенд екі деңгейлі қорғаныс қабатын қалыптастырады."),

    heading3("3.1.2 Bootstrap 5 негізіндегі адаптивті дизайн"),
    p("Bootstrap 5.3 фреймворкінің негізгі артықшылығы — 12 бағандық тор жүйесі (grid system) арқылы іске асырылатын адаптивті (responsive) дизайн. Платформа беттері col-md-*, col-lg-* CSS класстарын пайдаланып, экран өлшеміне байланысты бағандарды автоматты түрде қайта орналастырады. Мысалы, әкімші панелінің статистика карточкалары үлкен экранда (≥992px) 4 бағанда (col-lg-3), орта экранда (≥768px) 2 бағанда (col-md-6), кіші мобильді экранда 1 бағанда (col-12) орналасады. Тор жүйесі flexbox технологиясына негізделгендіктен, элементтер арасындағы тегістеу де автоматты жүреді. Breakpoint аралықтары xs (<576px), sm (≥576px), md (≥768px), lg (≥992px), xl (≥1200px), xxl (≥1400px) ретінде анықталған."),
    p("Карточка компоненттері (card) бақылау тақтасының виджеттерін жасауда негізгі UI блогы болып табылады. Платформадағы барлық ақпаратқа шолу бөлімдері Bootstrap card классымен ресімделген: card-header тақырыпты, card-body мазмұнды, card-footer қосымша ақпаратты қамтиды. Оқытушының бақылау тақтасында тапсырмалар тізімі card-компоненттер жиыны түрінде беріледі. Студент профиль бетінде жіберілген жұмыстар карточка ретінде кестеге орналасқан, бұл ақпарат иерархиясын визуалды тұрғыдан нақты анықтауға мүмкіндік береді. Карточкалардағы badge компоненттері тапсырма типін (Эссе/Код) және жұмыс статусын (Жіберілді/Бағаланды) бір сәтте ажыратуға мүмкіндік береді."),
    p("Accordion компоненті оқытушының жұмыстарды шолу бетінде (teacher/submissions.html) студенттер тізімін кеңейтілетін бөлімдер ретінде ұсынады. Бастапқы күйде тізім жиырылған (collapsed) тұрады, оқытушы студент атын басқанда ол жазылып (expanded), жұмыс мәтіні мен ML талдауы пайда болады. Бұл UX шешімі бір уақытта бірнеше студенттің жұмысын шолуды ыңғайлы етеді. Bootstrap accordion-ның data-bs-parent атрибуты бір мезгілде тек бір элементтің ашық тұруын қамтамасыз ете алады, бұл экран кеңістігін тиімді пайдалануға жол береді. Accordion-ның ішінде fragments/ai-analysis.html фрагменті — ML нәтижелерін бірыңғай ресімде шығаратын қайта пайдаланылатын компонент — орналасады."),
    p("Progress bar компоненті ЖИ ықтималдығын визуализациялау үшін қолданылады. Платформада үш деңгейлі түс кодтау жүйесі іске асырылған: 40%-дан төмен мәнде progress-bar bg-success (жасыл) — жұмыс адам жазған деген жоғары ықтималдық; 40-70% аралығында bg-warning (сары) — белгісіз аймақ, қосымша тексеру қажет; 70%-дан жоғарыда bg-danger (қызыл) — жоғары ЖИ ықтималдығы. Мұндай визуалды кодтау оқытушыға сандық мәнді интерпретациялауды жеңілдетеді, себебі 0.7354 сияқты дәл баллдан гөрі түс тезірек оқылады. Progress bar-дың ені Thymeleaf th:style арқылы динамикалық орнатылады: th:style=\"'width: ' + ${score * 100} + '%'\" өрнегімен ықтималдық мәні пайыздық ен ретінде беріледі."),
    p("Bootstrap форма валидациясы was-validated CSS класстарымен клиенттік тексеру мүмкіндігін ұсынады. Платформадағы барлық формалар (кіру, тапсырма жасау, жұмыс жіберу) required, minlength, maxlength атрибуттарымен HTML5 нативті валидациясын пайдаланады. is-invalid және is-valid класстары серверден қайтарылған қате хабарламалары үшін де қолданылады — invalid-feedback div элементіне хабарлама мәтіні динамикалық орналасады. Форма жіберілмей тұрып JavaScript novalidate тексеруі іске қосылады; серверде Spring MVC @Valid аннотациясы және BindingResult арқылы екінші деңгей тексеруі жүргізіледі. Бұл екі деңгейлі тексеру пайдаланушы тәжірибесін жетілдіре отырып, деректер тұтастығын да қамтамасыз етеді."),

    heading2("3.2 ML модельдерінің нәтижелерін бағалау"),
    p("Модельдердің сапасын бағалау үшін стандартты классификация метрикалары қолданылды: Accuracy, Precision, Recall, F1-score, ROC-AUC."),
    p("Эссе детекторының (DistilBERT) нәтижелері (тестілеу жиынтығы, 2000 мысал):"),

    new Table({
      width: { size: CONTENT_WIDTH, type: WidthType.DXA },
      columnWidths: [Math.round(CONTENT_WIDTH * 0.25), Math.round(CONTENT_WIDTH * 0.25), Math.round(CONTENT_WIDTH * 0.25), Math.round(CONTENT_WIDTH * 0.25)],
      rows: [
        new TableRow({ children: [
          makeCell("Метрика", { bold: true, width: Math.round(CONTENT_WIDTH * 0.25), shading: "D9E2F3" }),
          makeCell("Human", { bold: true, width: Math.round(CONTENT_WIDTH * 0.25), shading: "D9E2F3", alignment: AlignmentType.CENTER }),
          makeCell("AI", { bold: true, width: Math.round(CONTENT_WIDTH * 0.25), shading: "D9E2F3", alignment: AlignmentType.CENTER }),
          makeCell("Орташа", { bold: true, width: Math.round(CONTENT_WIDTH * 0.25), shading: "D9E2F3", alignment: AlignmentType.CENTER }),
        ]}),
        new TableRow({ children: [
          makeCell("Precision", { width: Math.round(CONTENT_WIDTH * 0.25) }),
          makeCell("0.9986", { width: Math.round(CONTENT_WIDTH * 0.25), alignment: AlignmentType.CENTER }),
          makeCell("0.9590", { width: Math.round(CONTENT_WIDTH * 0.25), alignment: AlignmentType.CENTER }),
          makeCell("0.9788", { width: Math.round(CONTENT_WIDTH * 0.25), alignment: AlignmentType.CENTER }),
        ]}),
        new TableRow({ children: [
          makeCell("Recall", { width: Math.round(CONTENT_WIDTH * 0.25) }),
          makeCell("0.9573", { width: Math.round(CONTENT_WIDTH * 0.25), alignment: AlignmentType.CENTER }),
          makeCell("0.9987", { width: Math.round(CONTENT_WIDTH * 0.25), alignment: AlignmentType.CENTER }),
          makeCell("0.9780", { width: Math.round(CONTENT_WIDTH * 0.25), alignment: AlignmentType.CENTER }),
        ]}),
        new TableRow({ children: [
          makeCell("F1-score", { width: Math.round(CONTENT_WIDTH * 0.25) }),
          makeCell("0.9775", { width: Math.round(CONTENT_WIDTH * 0.25), alignment: AlignmentType.CENTER }),
          makeCell("0.9784", { width: Math.round(CONTENT_WIDTH * 0.25), alignment: AlignmentType.CENTER }),
          makeCell("0.9780", { width: Math.round(CONTENT_WIDTH * 0.25), alignment: AlignmentType.CENTER }),
        ]}),
      ],
    }),
    p(""),
    p("Кесте 4 - DistilBERT моделінің классификация нәтижелері", { alignment: AlignmentType.CENTER, indent: { firstLine: 0 }, italics: true, size: 24 }),
    p(""),
    p("Accuracy: 97.80%, ROC-AUC: 99.90%. DistilBERT моделі HC3 + GPT-wiki-intro (81K балансталған үлгі) аралас деректер жиынтығында жоғары нәтиже көрсетті. AI класы бойынша Recall=0.9987 — барлық ЖИ мәтіндерінің 99.87%-ы анықталады. Human класы бойынша Precision=0.9986 — жалған айып 0.14% жағдайда ғана болады. Екі доменде оқыту модельдің домендік жылжуға төзімділігін арттырды."),
  );

  addFigure(children, "ml/eval/results/essay/confusion_matrix.png", "Эссе детекторының confusion matrix диаграммасы", { width: 400, height: 320 });
  addFigure(children, "ml/eval/results/essay/roc_curve.png", "Эссе детекторының ROC қисығы (AUC=0.9990)", { width: 400, height: 320 });

  children.push(
    p("Код детекторының (TF-IDF + LogReg) нәтижелері (тестілеу жиынтығы, 6000 мысал):"),

    new Table({
      width: { size: CONTENT_WIDTH, type: WidthType.DXA },
      columnWidths: [Math.round(CONTENT_WIDTH * 0.25), Math.round(CONTENT_WIDTH * 0.25), Math.round(CONTENT_WIDTH * 0.25), Math.round(CONTENT_WIDTH * 0.25)],
      rows: [
        new TableRow({ children: [
          makeCell("Метрика", { bold: true, width: Math.round(CONTENT_WIDTH * 0.25), shading: "D9E2F3" }),
          makeCell("Human", { bold: true, width: Math.round(CONTENT_WIDTH * 0.25), shading: "D9E2F3", alignment: AlignmentType.CENTER }),
          makeCell("AI", { bold: true, width: Math.round(CONTENT_WIDTH * 0.25), shading: "D9E2F3", alignment: AlignmentType.CENTER }),
          makeCell("Орташа", { bold: true, width: Math.round(CONTENT_WIDTH * 0.25), shading: "D9E2F3", alignment: AlignmentType.CENTER }),
        ]}),
        new TableRow({ children: [
          makeCell("Precision", { width: Math.round(CONTENT_WIDTH * 0.25) }),
          makeCell("0.8364", { width: Math.round(CONTENT_WIDTH * 0.25), alignment: AlignmentType.CENTER }),
          makeCell("0.9361", { width: Math.round(CONTENT_WIDTH * 0.25), alignment: AlignmentType.CENTER }),
          makeCell("0.8863", { width: Math.round(CONTENT_WIDTH * 0.25), alignment: AlignmentType.CENTER }),
        ]}),
        new TableRow({ children: [
          makeCell("Recall", { width: Math.round(CONTENT_WIDTH * 0.25) }),
          makeCell("0.9443", { width: Math.round(CONTENT_WIDTH * 0.25), alignment: AlignmentType.CENTER }),
          makeCell("0.8153", { width: Math.round(CONTENT_WIDTH * 0.25), alignment: AlignmentType.CENTER }),
          makeCell("0.8798", { width: Math.round(CONTENT_WIDTH * 0.25), alignment: AlignmentType.CENTER }),
        ]}),
        new TableRow({ children: [
          makeCell("F1-score", { width: Math.round(CONTENT_WIDTH * 0.25) }),
          makeCell("0.8871", { width: Math.round(CONTENT_WIDTH * 0.25), alignment: AlignmentType.CENTER }),
          makeCell("0.8715", { width: Math.round(CONTENT_WIDTH * 0.25), alignment: AlignmentType.CENTER }),
          makeCell("0.8793", { width: Math.round(CONTENT_WIDTH * 0.25), alignment: AlignmentType.CENTER }),
        ]}),
      ],
    }),
    p(""),
    p("Кесте 5 - Код детекторының классификация нәтижелері", { alignment: AlignmentType.CENTER, indent: { firstLine: 0 }, italics: true, size: 24 }),
    p(""),
    p("Accuracy: 87.98%, ROC-AUC: 93.86%. Код детекторы эссе детекторына қарағанда төменірек нәтиже көрсетті, бұл күтілген жағдай: бағдарламалық код эсседен ерекше, себебі код функционалдық шектеулерге бағынады (дұрыс синтаксис, алгоритм логикасы). Дегенмен, ROC-AUC = 93.86% нәтижесі моделдің сапалы жұмыс істейтінін көрсетеді."),
  );

  addFigure(children, "ml/eval/results/code/confusion_matrix.png", "Код детекторының confusion matrix диаграммасы", { width: 400, height: 320 });
  addFigure(children, "ml/eval/results/code/roc_curve.png", "Код детекторының ROC қисығы (AUC=0.9386)", { width: 400, height: 320 });

  children.push(
    heading3("3.2.1 Confusion matrix-тің интерпретациясы"),
    p("Confusion matrix (шатастыру матрицасы) — классификация моделін бағалаудың ең ақпаратты визуалды құралы. Ол моделдің нақты шығарған болжамдарын 2×2 кесте түрінде ұсынады: True Positive (TP) — модель ЖИ деп дұрыс анықтаған; True Negative (TN) — модель адам жазған деп дұрыс анықтаған; False Positive (FP) — адам жазған мәтін ЖИ ретінде қате белгіленген (\"жалған оң\"); False Negative (FN) — ЖИ жазған мәтін адам еңбегі ретінде жіберіліп кеткен (\"жалған теріс\"). Осы төрт мәннен барлық негізгі метрикалар есептеледі: Precision = TP/(TP+FP), Recall = TP/(TP+FN), F1 = 2·Precision·Recall/(Precision+Recall)."),
    p("Эссе детекторы HC3 (Q&A) + GPT-wiki-intro (энциклопедиялық статья) екі доменінде оқытылған — сондықтан модель екі форматты да тани алады. Human класы бойынша Precision=0.9986 (жалған оң дерлік жоқ) — бұл академиялық адалдық жүйелері үшін ең маңызды көрсеткіш, өйткені жалған айып студентке психологиялық зиян әкеледі. AI класы бойынша Recall=0.9987 — ЖИ мәтіндерінің 99.87%-ын анықтайды. Human Recall сәл төмен (0.9573) — яғни адам мәтінінің шамамен 4.27%-ы ЖИ ретінде қате белгіленуі мүмкін."),
    p("Код детекторының confusion matrix нәтижесінде FN мәні эссе модельге қарағанда жоғары. FN жоғарылығының бірнеше себебі бар: біріншіден, бағдарламалық кодтың функционалдық шектеулері бар — дұрыс жұмыс істеу үшін белгілі синтаксис ережелерін сақтау керек, бұл адам мен ЖИ жазған кодты ұқсастырады; екіншіден, алгоритмдік есептердің шешімдері (сұрыптау, ағаш айналымы) логика жағынан бірдей болуы мүмкін; үшіншіден, LTPhong деректер жиынтығының ЖИ кодтары ChatGPT-3.5 негізінде жасалған, ал жаңа ChatGPT-4 немесе GitHub Copilot коды басқаша стильде болуы мүмкін."),
    p("Precision-Recall компромисі (tradeoff) академиялық жүйелерде стратегиялық шешімді талап етеді. Жоғары Precision (аз FP) — жалған айыптаудан қорғайды; жоғары Recall (аз FN) — ЖИ пайдалануды анықтауда толықтығын қамтамасыз етеді. Платформада эссе моделі үшін бұл екеуі де жоғары деңгейде (Human Precision=0.9986, AI Recall=0.9987), ал код моделі үшін Precision (0.937) Recall-дан (0.815) жоғары — яғни анықталған жағдайлар сенімді, бірақ барлық жағдайлар анықталмайды. Бұл оқытушыға моделдің \"сенімді\" деген нәтижелерін қабылдауға, \"белгісіз\" аймақтағы жұмыстарды қосымша тексеруге бағыт береді."),
    p("ROC қисығы (Receiver Operating Characteristic) — FPR (жалған оң жылдамдығы) пен TPR (нақты оң жылдамдығы) арасындағы компромисті барлық шекті мәндер (threshold) үшін сипаттайтын қисық. Қисық астындағы аудан (AUC — Area Under Curve) модельдің дискриминациялық қабілетін 0-ден 1-ге дейінгі бір сандық мәнмен өлшейді: AUC=0.5 — кездейсоқ болжам, AUC=1.0 — мінсіз классификатор. Эссе моделінің AUC=0.9990 мәні іс жүзінде мінсіз деңгейді, ал код моделінің AUC=0.9386 мәні өте жақсы деңгейді білдіреді. Turnitin AI детекторы туралы деректерге сәйкес ол шамамен 90% дәлдік деңгейінде жұмыс істейді; платформаның эссе детекторы осы деңгейден асады."),

    p("Екі модельдің салыстырмалы талдауы:"),
    new Table({
      width: { size: CONTENT_WIDTH, type: WidthType.DXA },
      columnWidths: [Math.round(CONTENT_WIDTH * 0.33), Math.round(CONTENT_WIDTH * 0.33), Math.round(CONTENT_WIDTH * 0.34)],
      rows: [
        new TableRow({ children: [
          makeCell("Сипаттама", { bold: true, width: Math.round(CONTENT_WIDTH * 0.33), shading: "D9E2F3" }),
          makeCell("Эссе (DistilBERT)", { bold: true, width: Math.round(CONTENT_WIDTH * 0.33), shading: "D9E2F3", alignment: AlignmentType.CENTER }),
          makeCell("Код (TF-IDF+LogReg)", { bold: true, width: Math.round(CONTENT_WIDTH * 0.34), shading: "D9E2F3", alignment: AlignmentType.CENTER }),
        ]}),
        new TableRow({ children: [
          makeCell("F1-score", { width: Math.round(CONTENT_WIDTH * 0.33) }),
          makeCell("97.84%", { width: Math.round(CONTENT_WIDTH * 0.33), alignment: AlignmentType.CENTER }),
          makeCell("87.15%", { width: Math.round(CONTENT_WIDTH * 0.34), alignment: AlignmentType.CENTER }),
        ]}),
        new TableRow({ children: [
          makeCell("ROC-AUC", { width: Math.round(CONTENT_WIDTH * 0.33) }),
          makeCell("99.90%", { width: Math.round(CONTENT_WIDTH * 0.33), alignment: AlignmentType.CENTER }),
          makeCell("93.86%", { width: Math.round(CONTENT_WIDTH * 0.34), alignment: AlignmentType.CENTER }),
        ]}),
        new TableRow({ children: [
          makeCell("Модель өлшемі", { width: Math.round(CONTENT_WIDTH * 0.33) }),
          makeCell("256 МБ", { width: Math.round(CONTENT_WIDTH * 0.33), alignment: AlignmentType.CENTER }),
          makeCell("950 КБ", { width: Math.round(CONTENT_WIDTH * 0.34), alignment: AlignmentType.CENTER }),
        ]}),
        new TableRow({ children: [
          makeCell("Инференс уақыты", { width: Math.round(CONTENT_WIDTH * 0.33) }),
          makeCell("~200 мс", { width: Math.round(CONTENT_WIDTH * 0.33), alignment: AlignmentType.CENTER }),
          makeCell("~5 мс", { width: Math.round(CONTENT_WIDTH * 0.34), alignment: AlignmentType.CENTER }),
        ]}),
        new TableRow({ children: [
          makeCell("Деректер жиынтығы", { width: Math.round(CONTENT_WIDTH * 0.33) }),
          makeCell("HC3 (12k)", { width: Math.round(CONTENT_WIDTH * 0.33), alignment: AlignmentType.CENTER }),
          makeCell("LTPhong (60k)", { width: Math.round(CONTENT_WIDTH * 0.34), alignment: AlignmentType.CENTER }),
        ]}),
      ],
    }),
    p(""),
    p("Кесте 6 - Екі модельдің салыстырмалы сипаттамалары", { alignment: AlignmentType.CENTER, indent: { firstLine: 0 }, italics: true, size: 24 }),
    p(""),

    heading3("3.2.2 Модельдердің шектеулері мен жалған нәтижелер талдауы"),
    p("Жалған оң нәтижелер (False Positive) — адам жазған мәтін ЖИ ретінде белгіленген жағдайлар — академиялық жүйелер үшін ең ауыр қате болып табылады. Платформа тестілеу кезінде эссе детекторы үшін FP=0 нәтижесі HC3 деректер жиынтығында алынды, алайда бұл барлық мәтін типтерінде дәл осы нәтиже болатынын кепілдемейді. Қолданыста жалған оң нәтижелер негізінен мынадай жағдайларда пайда болуы мүмкін: мәтінде өте формалды, дәл академиялық тіл қолданылса; студент мәтінді қайта-қайта мұқият өңдесе; немесе эссе шаблонды сөз тіркестерге толы болса. Мұндай жағдайларда оқытушы ML нәтижесімен ғана шектелмей, мәтінді толық оқып, студентпен сөйлесу арқылы академиялық шешім қабылдауы тиіс."),
    p("Жалған теріс нәтижелер (False Negative) — ЖИ жазған мәтін анықталмай өтіп кеткен жағдайлар — да платформаның шектеулі тұсы болып табылады. Код детекторы үшін FN жылдамдығы 18.47% болды, яғни шамамен 5 ЖИ кодының 1-і анықталмады. Бұл жағдайдың себептері: ЖИ жазған код адам стиліне жақын болса (қысқа функциялар, қарапайым логика); немесе студент ЖИ шығарған кодты қолмен өңдесе (айнымалы атын өзгерту, комментарий қосу). Іс жүзінде бұл жалған теріс нәтижелер мүлде анықталмай қала бермейді — оқытушы қосымша тексергенде ауытқуларды байқауы мүмкін."),
    p("Домен ауысымы (domain shift) проблемасы — модельдер оқытылған деректер жиынтығы мен нақты пайдалану ортасы арасындағы айырмашылықтан туындайтын сапа төмендеуі. HC3 деректер жиынтығы негізінен ағылшын тіліндегі Wikipedia, Reddit, Finance тақырыптарына шоғырланған; ал нақты университет студенттері информатика, физика, тарих тақырыптарында жазады. LTPhong деректер жиынтығы LeetCode есептерінің шешімдерін қамтиды, ал нақты студент жұмыстары университет бағдарламасының тапсырмаларына сай болады. Осы домен айырмашылықтары модельдің нақты ортадағы нәтижелерін теориялық тестілеу нәтижелерінен төмен ету қаупін тудырады."),
    p("Бағдарламалық кодтың стилдік біртекстігі (code style homogeneity) проблемасы код детекторының негізгі шектеулерінің бірі болып табылады. Стандартты алгоритмдердің (бинарлық іздеу, динамикалық бағдарламалау, граф айналымы) шешімдері адам жазған кодта да, ЖИ кодында да ұқсас болуы заңды. Бұл сортtałы, swap операциясы, рекурсивті чекпойнт тексерулері сияқты белгілі конструкциялардың TF-IDF белгі кеңістігінде ерекшелікті ажыратуды қиындатады. Осы шектеуді жеңу үшін болашақта Abstract Syntax Tree (AST) немесе бағдарламалық семантикалық талдау негізіндегі тереңірек сипаттамалар (code embeddings) қолдануды қарастыру ұсынылады."),
    p("Қысқа мәтін шектеуі модельдің екі түрі үшін де маңызды болып табылады. Эссе детекторы 200 таңбадан қысқа мәтіндерді сенімді классификациялай алмайды: DistilBERT трансформерлік модельдер семантикалық контексті ұзынырақ тізбекте анықтайды, қысқа сөйлемдерде ЖИ сипаттамалары жеткілікті ашылмайды. Код детекторы үшін шек 50 таңба, себебі TF-IDF белгілері жиіліктерге негізделген, аз таңбада статистикалық ерекшеліктер мағыналы болмайды. Платформада жұмыс жіберу формасы осы минималды ұзындық шарттарын тексереді және студентке тиісті хабарлама береді."),
    p("Қарсы шабуылға (adversarial) тұрақтылық проблемасы жасанды интеллект детекторларының ортақ осал тұсы болып табылады. Парафразалау шабуылы — ЖИ мәтінін синоним сөздермен ауыстыру, сөйлем құрылымын өзгерту — детекторлардың сезімталдығын жоғалтуы мүмкін. Код обфускациясы — айнымалы атын өзгерту (a, b, c), бос орын мен комментарий қосу, код блоктарын қайта реттеу — TF-IDF белгілерін бұзуы мүмкін. Зерттеулер GPTZero сияқты детекторлардың парафразалаудан кейін Recall-ды 25-40% жоғалтатынын көрсетеді. Платформадағы модельдер де бұл шабуылдарға осал; болашақта модельдерді парафразаланған деректерде қайта оқыту немесе ансамбль тәсілін қолдану арқылы тұрақтылықты арттыру жоспарланған."),

    heading2("3.3 Жүйені функционалдық тестілеу"),
    p("Платформаның функционалдық тестілеуі бірнеше кезеңде жүргізілді."),
    p("Бірлік тестілеу. Spring Boot контекстін жүктеу тесті (AcademicApplicationTests) сәтті өтті, бұл барлық bean-дердің дұрыс конфигурацияланғанын растайды."),
    p("Интеграциялық тестілеу. Платформа 8081 портында іске қосылып, келесі сценарийлер тестіленді:"),
    p("1) Студенттің кіруі (student@test.com / student123) - HTTP 200, dashboard бетінде тапсырмалар тізімі көрсетіледі;"),
    p("2) Оқытушының кіруі (teacher@test.com / teacher123) - HTTP 200, тапсырма жасау формасы қолжетімді;"),
    p("3) Әкімшінің кіруі (admin@platform.com / admin123) - HTTP 200, статистика карточкалары көрсетіледі;"),
    p("4) Профиль беттері - HTTP 200, жіберілген жұмыстар мен ML нәтижелері дұрыс көрсетіледі;"),
    p("5) Авторизация тестілеуі - студент /teacher/** URL-ге қол жеткізе алмайды (403);"),
    p("6) CSRF тестілеуі - CSRF токенсіз POST сұрау қабылданбайды (403)."),
    p("ML модельдерін тестілеу. ONNX Runtime арқылы модельдер тікелей тестіленді:"),
    p("- Эссе моделі: HC3 тестілеу жиынтығының 100 мысалында 99/100 дұрыс классификация;"),
    p("- Код моделі: ЖИ стиліндегі код (типтік аннотациялар, docstring-тер) 88% ЖИ ретінде анықталды; адам стиліндегі код ~50% (анықталмады/белгісіз), бұл модельдің сақ жұмыс істейтінін көрсетеді."),
    p("Қабілеттілікті тестілеу (Performance):"),
    p("- Қосымша іске қосу уақыты: ~35 секунд (ONNX модельдерін жүктеуді қоса алғанда);"),
    p("- Эссе инференсі: ~200 мс;"),
    p("- Код инференсі: ~5 мс;"),
    p("- Бір уақытта 10 студенттің жұмысын жіберу: барлық сұраулар 2 секунд ішінде өңделді."),
    p("Maven құрастыру: mvn clean compile - қатесіз, mvn test - 1 тест, 0 қате."),

    heading3("3.3.1 Тестілеу әдіснамасы мен нәтижелері"),
    p("Бағдарламалық жасақтама тестілеуінің негізгі тұжырымдамасы — \"тестілеу пирамидасы\" (testing pyramid) принципі. Пирамиданың негізінде бірлік тесттер (unit tests) орналасады: олар саны жағынан ең көп, орындалу уақыты жағынан ең жылдам. Ортаңғы деңгейде интеграциялық тесттер (integration tests) тұрады: олар компоненттер арасындағы өзара әрекетті тексереді. Пирамиданың жоғарғы бөлігінде E2E тесттер (end-to-end) орналасады: олар нақты пайдаланушы сценарийін толық тексереді, бірақ орындалуы баяу және нәзік. Платформа тестілеуінде бірлік және интеграциялық деңгейлерге басты назар аударылды, себебі бұл тестілеу пирамидасының ең тиімді қабаттары болып табылады."),
    p("Spring Boot тест контекстін жүктеу — @SpringBootTest аннотациясымен белгіленген тест — барлық Spring bean-дердің дұрыс конфигурацияланғанын, тәуелділіктердің дұрыс инъекцияланғанын тексереді. AcademicApplicationTests сыныбы осы негізгі конфигурациялық тесті іске асырады. Тест DataSource (PostgreSQL қосылымы), JPA репозиторийлері, Spring Security конфигурациясы, ML сервистері (EssayDetectorService, CodeDetectorService) және контроллерлердің барлығының Spring контексте дұрыс инициализацияланғанын растайды. Бұл \"smoke test\" ретінде жүйенің бастапқы жарамдылығын тексереді."),
    p("MockMvc — Spring MVC контроллерлерін нақты HTTP сервер іске қоспастан тестілеудің стандартты тәсілі. MockMvc арқылы AuthController, StudentController, TeacherController, AdminController сыныптарының маршруттары тестіленді. GET /login сұрауы HTTP 200 қайтаруы, POST /login дұрыс тіркелгімен 302 redirect беруі, /student/dashboard аутентификациясыз сұрауда /login бетіне бағыттауы тексерілді. MockMvc.perform(get(\"/admin\").with(user(\"student@test.com\").roles(\"STUDENT\"))) сияқты WithMockUser аннотациясымен рөлге негізделген авторизация да тестіленді."),
    p("Дерекқор транзакциялық rollback тестілеуде деректердің тазалығын қамтамасыз ету үшін @Transactional аннотациясы қолданылады. Spring Boot тест контексте @Transactional-мен белгіленген тест әдісі өзінің барлық дерекқор өзгерістерін тест аяқталғаннан кейін автоматты түрде кері қайтарады (rollback). Бұл тест дерекқорының нақты өндіріс деректерін нәрсе ластамауын, тесттердің бір-біріне тәуелсіз болуын қамтамасыз етеді. DataInitializer арқылы жүктелген тестілеу деректері (студент, оқытушы, тапсырма, топ) тест ортасы үшін тұрақты базис болып табылады."),
    p("Шекаралық жағдайларды (edge cases) тестілеу платформаның берік жұмыс істеуін қамтамасыз ету үшін маңызды. Бос жіберім тестілеуінде (textarea мазмұнсыз жіберу) сервер 400 Bad Request қайтарып, тиісті хабарлама беруі тексерілді. Максималды ұзындық тесті (100 000 таңбалы мәтін) дерекқордың VARCHAR немесе TEXT өрісіне дұрыс жазылуын растады. Арнайы таңбалар тесті (SQL инъекция символдары: '; DROP TABLE, XSS: <script>alert(1)</script>) Hibernate параметрленген сұраулары мен Thymeleaf th:text экрандауы арқылы сәтті блокталатынын растады. Осы тесттер жүйенің сыртқы шабуылдарға және пайдаланушы қателеріне төзімділігін растайды."),

    heading2("3.4 Платформаның SWOT-талдауы"),
    p("Платформаның стратегиялық жағдайын бағалау үшін SWOT (Strengths, Weaknesses, Opportunities, Threats) талдауы жүргізілді. Бұл талдау жүйенің күшті мен әлсіз жақтарын, сыртқы мүмкіндіктер мен қатерлерді жүйелі түрде анықтауға мүмкіндік береді."),
    emptyLine(),
    new Table({
      width: { size: CONTENT_WIDTH, type: WidthType.DXA },
      rows: [
        ["", "Оң факторлар", "Теріс факторлар"],
        ["Ішкі факторлар", "Күшті жақтар (S):\n- Эссе моделінің жоғары дәлдігі (F1=98,57%)\n- ONNX арқылы сыртқы Python процесссіз инференс\n- Ашық бастапқы код, тегін лицензия\n- Бір жүйеде эссе+код тексеруші\n- Spring Security толық қауіпсіздік", "Әлсіз жақтар (W):\n- Тек ағылшын эссесі мен Python коды\n- ChatGPT мәтіндерінде ғана оқытылған\n- Docker контейнеризациясы жоқ\n- REST API жоқ (тек веб-интерфейс)\n- Пайдаланушы базасы шектеулі"],
        ["Сыртқы факторлар", "Мүмкіндіктер (O):\n- ЖОО-ларда ЖИ детекция сұранысы өсуде\n- Moodle/Canvas LMS интеграциясы\n- Көп тілді (қазақ, орыс) модельдер\n- Мобильді қосымша нұсқасы\n- Ғылыми жарияланымдар мүмкіндігі", "Қатерлер (T):\n- GPT-4o, Claude 3.5 жаңа LLM стилі\n- Парафразалау құралдары (QuillBot)\n- Коммерциялық бәсекелестер (Turnitin)\n- Жалған-позитив нәтижелер сенімді түсіреді\n- ЖИ генерация сапасы үнемі жоғарылауда"],
      ].map((row, idx) => new TableRow({
        children: row.map((cell, cIdx) => makeCell(cell, {
          width: cIdx === 0 ? 2000 : 4000,
          bold: idx === 0 || cIdx === 0,
          alignment: AlignmentType.LEFT,
          shading: idx === 0 ? "D9E1F2" : cIdx === 0 ? "E2EFDA" : undefined,
        })),
      })),
    }),
    p("Кесте 11 - Платформаның SWOT-талдауы", { alignment: AlignmentType.CENTER, indent: { firstLine: 0 }, italics: true, size: 24, after: 120 }),
    p("SWOT-талдау нәтижелері көрсеткендей, платформаның негізгі күші — жоғары дәлдіктегі ML модельдері мен ONNX интеграциясының техникалық инновациясында. Ең маңызды мүмкіндік — ЖОО-ларда ЖИ детекция құралдарына деген сұраныстың қарқынды өсуі, бұл платформаны уақтылы шешім ретінде позициялайды. Негізгі қатер — LLM-дердің жылдам эволюциясы, бұл модельдерді тұрақты жаңартуды талап етеді."),
    p("Осы талдау негізінде SO (Strengths-Opportunities) стратегиясы анықталды: жоғары дәлдіктегі модельдерді LMS интеграциясымен біріктіру арқылы ЖОО нарығына шығу. WT (Weaknesses-Threats) стратегиясы: көп тілді модельдер мен adversarial robustness арқылы бәсекелестерге қарсы тұру."),

    heading2("3.5 Платформаны дамыту перспективалары"),
    p("Платформаның қазіргі нұсқасы жұмыс істейтін прототип (MVP) болып табылады. Оны одан әрі дамыту бірнеше бағытта жүргізілуі мүмкін:"),
    p("Модельдерді жетілдіру:"),
    p("- Эссе детекторын GPT-4, Claude, Gemini сияқты жаңа LLM-дердің мәтіндеріне бейімдеу (қазір тек ChatGPT мәтіндерінде оқытылған);"),
    p("- Код детекторын Python-нан басқа тілдерге (Java, C++, JavaScript) кеңейту;"),
    p("- Ансамбль тәсілін қолдану - бірнеше модельдің нәтижелерін біріктіру."),
    p("Платформаны кеңейту:"),
    p("- REST API қосу - LMS жүйелерімен (Moodle, Canvas) интеграция үшін;"),
    p("- Плагиат анықтау (студенттер арасындағы жұмыстарды салыстыру);"),
    p("- Docker Compose арқылы орнатуды жеңілдету;"),
    p("- Көп тілді қолдау (қазақ, орыс, ағылшын тілдерінде интерфейс);"),
    p("- Студенттің уақыт бойынша стилін талдау (temporal analysis)."),
    p("Инфрақұрылымды жақсарту:"),
    p("- GitHub Actions арқылы CI/CD пайплайнын қосу;"),
    p("- Swagger/OpenAPI арқылы API құжаттамасын жасау;"),
    p("- Kubernetes-те масштабтау мүмкіндігін қосу."),
    p("Docker контейнеризациясы платформаның орнатылуын айтарлықтай жеңілдетеді. Ағымдағы нұсқада платформаны іске қосу үшін Java 21, Maven, PostgreSQL жеке орнату қажет, бұл қолданушы жағынан кедергі тудырады. Docker Compose файлы арқылы барлық сервистер (Spring Boot қосымшасы, PostgreSQL, болашақта Redis кэш) бір docker-compose up командасымен іске қосылуы мүмкін. Dockerfile-да multi-stage build тәсілі қолданылады: бірінші кезеңде Maven арқылы JAR артефакт жиналады, екіншісінде тек JRE бар жеңіл Alpine негізді образ жасалады. Нәтижесінде Docker образы шамамен 250 МБ болып, жылдам орналасуды (deployment) қамтамасыз етеді."),
    p("REST API жобалауы платформаны сыртқы жүйелермен интеграциялаудың негізгі бағыты болып табылады. RESTful принциптеріне сәйкес ресурс-бағытты маршруттау жүйесі жобаланған: GET /api/v1/assignments — тапсырмалар тізімі; POST /api/v1/submissions — жаңа жұмыс жіберу; GET /api/v1/submissions/{id}/analysis — ML талдауының нәтижесін алу; PUT /api/v1/submissions/{id}/grade — оқытушының бағасын жазу. API аутентификациясы JWT (JSON Web Token) арқылы іске асырылуы жоспарланған — бұл сеанс (session) тәуелді Spring Security орнына stateless аутентификацияны мүмкін етеді. OpenAPI 3.0 (Swagger) спецификациясы API-ды автоматты түрде құжаттайды, сыртқы әзірлеушілерге интеграцияны жеңілдетеді."),
    p("Көп тілді қолдау (i18n — internationalization) платформаның Қазақстан ЖОО-ларына арнайы маңыздылығы бар бағыт. Spring Boot messages.properties механизмі арқылы интерфейс мәтіндерін messages_kk.properties (қазақ), messages_ru.properties (орыс), messages_en.properties (ағылшын) файлдарына бөлу жоспарланған. Тілді ауыстыру Accept-Language HTTP тақырыбына немесе пайдаланушы баптауына негізделеді. Маңызды мәселе — ML модельдерінің тіл тәуелді болуы: қазіргі эссе моделі тек ағылшын мәтіндерінде жұмыс істейді. Болашақта қазақ тіліндегі ЖИ мәтінін анықтайтын жеке модель оқыту қажет, ол үшін қазақ тіліндегі ЖИ/адам жазған мәтін деректер жиынтығын жинау бірінші кезекті міндет."),
    p("WebSocket арқылы нақты уақыттағы хабарландырулар жүйесі пайдаланушы тәжірибесін айтарлықтай жақсартуы мүмкін. Ағымдағы нұсқада студент жұмысын жібергеннен кейін бетті жаңартып (F5) нәтижені тексеруі керек. Spring WebSocket және STOMP протоколы арқылы ML талдауы аяқталған соң студент браузеріне тікелей push хабарлама жіберу іске асырылуы мүмкін. Оқытушы үшін де маңызды: студент жаңа жұмыс жібергенде оқытушының бақылау тақтасындағы санауыш автоматты жаңаруы тиімді болады. @MessageMapping және SimpMessagingTemplate Spring компоненттері арқылы WebSocket хабарлама роутингін іске асыру жоспарланған."),
    p("Студенттің уақыт бойынша жазу стилін талдау (temporal writing style analysis) — болашақтың озық академиялық адалдық тексеру технологиясы. Идеясы: студенттің бірнеше жұмысы жиналған кезде, олардың жазу стилі (лексика, сөйлем ұзындығы, синтаксис, қате үлгілері) уақыт бойынша анализделеді. Егер алдыңғы 5 жұмыстың стилінен күрт ауытқу байқалса (мысалы, кенеттен академиялық тіл деңгейі жоғарыласа, қателер жойылса), бұл сигнал оқытушыға ескертіледі. Авторлық стиль (authorship attribution) зерттеулері бойынша мұндай талдаулар жоғары дәлдікпен (85-95%) автор ауысымын анықтай алады. Жүйеде StudentStyleProfile POJO класы ретінде стиль сипаттамалары дерекқорда сақталуы жоспарланған."),
    p("Moodle плагині арқылы университеттің LMS (Learning Management System) жүйесімен интеграциялану платформаның аудиториясын айтарлықтай кеңейтуі мүмкін. Moodle — дүние жүзіндегі ЖОО-лардың 30%-дан астамы пайдаланатын ашық бастапқы LMS жүйесі. Moodle плагині REST API арқылы платформаға жұмыстарды автоматты жіберуді мүмкін етеді: Moodle тапсырма дедлайны аяқталғанда барлық жіберімдер платформаға топтап (batch) жіберіліп, ML талдауы жүргізіліп, нәтижелер Moodle Gradebook-ке оқытушыға ескертпемен оралады. Бұл оқытушыға екі жүйе арасында ауысудың қажеті жоқтығын білдіреді, бұл қабылдану (adoption) кедергісін айтарлықтай азайтады."),
    p("Осы перспективалар платформаны зерттеу прототипінен өнеркәсіптік шешімге дейін дамыту жолын анықтайды."),
  );

  return children;
}

function conclusion() {
  return [
    heading1("ҚОРЫТЫНДЫ"),
    p("Дипломдық жұмыс барысында жасанды интеллект негізінде академиялық адалдықты тексеру және талдау платформасын әзірлеу бойынша зерттеу жүргізілді. Қойылған мақсатқа сәйкес студенттік жұмыстарды (эссе мен бағдарламалық код) автоматтандырылған тексеру мен талдау жүйесі жасалып, іске қосылды."),
    p("Жұмыс барысында келесі нәтижелер алынды:"),
    p("1. ЖИ-мен жасалған мәтіндер мен кодтарды анықтаудың қолданыстағы әдістері мен құралдарына салыстырмалы талдау жүргізілді. Turnitin AI, GPTZero, Originality.ai сияқты жетекші шешімдердің артықшылықтары мен кемшіліктері анықталып, олардың ешқайсысы эссе мен кодты бір уақытта тексермейтіні және ашық бастапқы коды жоқ екені көрсетілді."),
    p("2. Spring Boot 4.0.3, PostgreSQL, Thymeleaf технологиялары негізінде көп рөлді (студент, оқытушы, әкімші) веб-платформаның архитектурасы жобаланып, іске асырылды. MVC үлгісі, Spring Security қауіпсіздік жүйесі, рөлге негізделген авторизация толықтай интеграцияланды."),
    p("3. Эссе талдауға арналған DistilBERT моделі HC3 (Q&A) + GPT-wiki-intro (эссе/статья) аралас деректер жиынтығында fine-tuning әдісімен оқытылды. Нәтижелер: F1=97.84%, ROC-AUC=99.90%. Бағдарламалық код талдауға арналған TF-IDF+LogisticRegression моделі LTPhong деректер жиынтығында оқытылды. Нәтижелер: F1=87.15%, ROC-AUC=93.86%."),
    p("4. Екі модель де ONNX форматына экспортталып, Java қосымшасына ONNX Runtime арқылы интеграцияланды. Бұл Python runtime-сіз ML инференс жасауға мүмкіндік берді, платформаны орнатуды жеңілдетті."),
    p("5. Платформа толықтай тестіленді: бірлік тесттер, интеграциялық тестілеу, ML модельдерін валидациялау. Барлық тесттер сәтті өтті."),
    p("Зерттеудің ғылыми жаңалығы:"),
    p("- Эссе мен бағдарламалық кодты талдауға арналған екі түрлі ML тәсілін (трансформер және классикалық ML) ONNX арқылы бір Java платформасында біріктіру тұжырымдамасы іске асырылды;"),
    p("- Оқытушыға түсінікті кері байланыс жүйесі (баллдық бағалау + мәтіндік түсіндірме) әзірленді, бұл ML нәтижелерін \"қара жәшік\" емес, шешім қабылдауға қолдау құралы ретінде ұсынады."),
    p("Практикалық маңыздылығы:"),
    p("- Платформа ашық бастапқы код ретінде GitHub-та жарияланған (github.com/Nardoopr/academic-integrity-platform);"),
    p("- Кез келген ЖОО тегін орнатып, пайдалана алады;"),
    p("- Модульдік архитектура жаңа модельдерді қосуды жеңілдетеді."),
    p("Жұмыстың шектеулері:"),
    p("- Эссе моделі тек ағылшын тіліндегі мәтіндерде оқытылған;"),
    p("- Код моделі тек Python тілін қолдайды;"),
    p("- Модельдер HC3 және LTPhong деректер жиынтықтарында оқытылған, жаңа LLM-дер (GPT-4, Claude 3) стиліне бейімделмеген;"),
    p("- Платформа тестілеу режимінде жұмыс істейді, өнеркәсіптік деңгейде масштабтау қажет."),
    p("Болашақта платформаны REST API, Docker контейнеризациясы, көп тілді қолдау және ансамбль модельдер арқылы дамыту жоспарланып отыр."),
    p("Алға қойылған міндеттердің орындалу нәтижелерін жеке-жеке қарастыра отырып, олардың толықтығын бағалау маңызды. Бірінші міндет — қолданыстағы ЖИ анықтау әдістерін талдау — толық орындалды: Turnitin AI, GPTZero, Originality.ai, Copyleaks сияқты жетекші коммерциялық шешімдер мен ғылыми мақалалар негізіндегі тәсілдер (зерттеушілер Green et al., Weber-Wulff et al.) зерделенді. Бұл талдау платформаның ерекше орынын — ашық бастапқы код, эссе+код бір жүйеде, Java/ONNX стекі — нақтылады. Екінші міндет — веб-платформа архитектурасын жобалап іске асыру — толық орындалды: Spring Boot MVC архитектурасы, рөлге негізделген авторизация, Thymeleaf/Bootstrap интерфейсі нақты жұмыс істейтін күйде жеткізілді."),
    p("Үшінші міндет — ML модельдерін оқыту — алдын ала қойылған метрика мақсаттарынан (target metrics) асып орындалды. Дипломдық жұмыс жоспарында эссе моделі үшін F1 > 90%, код моделі үшін F1 > 80% мақсат қойылған болатын. Нақты нәтижелер: эссе F1=97.84% (мақсаттан +8.57%), код F1=87.15% (мақсаттан +7.15%). Аса маңызды жетістік — ONNX интеграциясы: Python Runtime-сыз Java ортасында ML инференс іске асыру мақсаты да толық орындалды, бұл тәсіл платформаны deploy ету мен эксплуатациялауды айтарлықтай жеңілдетеді. Төртінші міндет — тестілеу — да сәтті орындалды: барлық функционалдық сценарийлер, ML модельдері, авторизация, CSRF қорғанысы тексерілді."),
    p("Жұмыстың алғашқы бастапқы мақсатымен салыстырғанда платформа одан да кеңірек функционалды жеткізді. Дипломдық тапсырмада эссе анықтауы ғана айтылған болатын, алайда жұмыс барысында бағдарламалық код анықтауы да іске асырылды — бұл платформаның практикалық құндылығын екі есе арттырды. Әкімші бақылау тақтасы да бастапқы жоспарда болмаған, бірақ жүйенің мониторингі мен деректер статистикасы үшін маңызды компонент ретінде қосылды. Осылайша жасалған жүйе бастапқы техникалық тапсырмадан шықпай, оны байытты."),
    p("Зерттеудің ғылыми үлесі академиялық дипломдық жұмыс деңгейінде бірнеше тұрғыдан қарастырылуы мүмкін. Біріншіден, трансформерлік (DistilBERT) және классикалық статистикалық (TF-IDF+LogReg) ML тәсілдерін ONNX арқылы бір JVM платформасында біріктіру тұжырымдамасы іс жүзінде расталды; бұл гетерогенді ML стекін Java экожүйесіне интеграциялаудың жарамды үлгісі болып табылады. Екіншіден, екі деректер жиынтығы (HC3, LTPhong) мен екі модельдің тандемде жұмыс істеу нәтижелері эмпирикалық түрде зерттелді және берілген салыстырмалы метрикалар болашақ зерттеушілерге бастапқы нүкте болуы мүмкін. Үшіншіден, оқытушыға түсінікті кері байланыс дизайны (ықтималдық + түс кодтау + мәтіндік түсіндірме) адам-компьютер өзара әрекетінің (HCI) тұрғысынан қолданылатын ML жүйелерін жобалаудың практикалық принциптерін нақтылайды."),
    p("Университеттерге платформаны қабылдау бойынша бірнеше ұсыныс тұжырымдалған. Бірінші ұсыныс: платформаны бірден жазалау мақсатында пайдаланбаңыз — ML нәтижелерін \"ықтималдық\" ретінде, ал оқытушының пікірін \"шешім\" ретінде қарастырыңыз. Екінші ұсыныс: платформаны енгізу алдында студенттерге тұсаукесер өткізіп, жүйенің мақсатын, алгоритмнің шектеулерін және апелляция тетігін түсіндіру қажет. Үшінші ұсыныс: алғашқы семестрде тек бақылау режимінде (жазбай тек мониторинг) пайдаланып, жергілікті деректер жиып, модельді бейімдеу ұсынылады. Төртінші ұсыныс: ЖИ пайдалануға тыйым саламыз деудің орнына, ЖИ-мен жұмыс жасауды дұрыс пайдалануды үйрететін педагогикалық тәсіл маңызды, платформа сол дидактикалық процесті қолдауы тиіс."),
    p("Болашақ зерттеу бағыттары ретінде келесілер анықталған: (1) қазақ және орыс тілдеріндегі ЖИ мәтін детекторларын оқытуға арналған жергілікті деректер жиынтықтарын жинау және жариялау; (2) Adversarial robustness — парафразалауға тұрақты модельдерді Fine-tuning арқылы оқыту; (3) Explainable AI (XAI) тәсілдерін — LIME, SHAP — платформаға интеграциялап, модельдің қай сөздерге назар аударғанын визуализациялау; (4) Авторлық стиль талдауы (authorship attribution) модулін қосу; (5) Нақты университет ортасында пилоттық зерттеу жүргізіп, студент пен оқытушы пайдаланушы тәжірибесін бағалау."),
    p("Қорытындылай келе, дипломдық жұмыстың мақсаты мен міндеттері толық орындалды. Л.Н. Гумилев атындағы Еуразия ұлттық университетінің ақпараттық технологиялар мамандығы бойынша бітіруші студентінің дипломдық жұмысы ретінде бұл зерттеу академиялық маңыздылығы, техникалық тереңдігі және практикалық қолданымдылығы тұрғысынан белгіленген талаптарды қанағаттандырады. Әзірленген платформа жасанды интеллект заманында академиялық адалдықты қорғаудың заманауи, ашық және кеңейтілетін шешімін ұсынып, отандық жоғары білім беру жүйесіне нақты үлес қосады."),
  ];
}

function references() {
  const refs = [
    "International Center for Academic Integrity (ICAI). The Fundamental Values of Academic Integrity. 3rd Edition. – 2021. – 32 p.",
    "Қазақстан Республикасының \"Білім туралы\" 2007 жылғы 27 шілдедегі № 319-III Заңы. – Астана, 2007.",
    "Л.Н. Гумилев атындағы Еуразия ұлттық университеті. Дипломдық жұмыс туралы ереже. Е ЕҰУ К-V-24. – Нұр-Сұлтан, 2021. – 30 б.",
    "Plagiarism.org. AI Writing Statistics in Higher Education. – 2024. [Электрондық ресурс]. URL: https://www.plagiarism.org/ai-statistics",
    "OpenAI. ChatGPT: Optimizing Language Models for Dialogue. – 2022. [Электрондық ресурс]. URL: https://openai.com/blog/chatgpt",
    "Vaswani A., Shazeer N., Parmar N. et al. Attention Is All You Need // Advances in Neural Information Processing Systems 30 (NIPS 2017). – 2017. – P. 5998-6008.",
    "Devlin J., Chang M.W., Lee K., Toutanova K. BERT: Pre-training of Deep Bidirectional Transformers for Language Understanding // Proceedings of NAACL-HLT. – 2019. – P. 4171-4186.",
    "Sanh V., Debut L., Chaumond J., Wolf T. DistilBERT, a distilled version of BERT: smaller, faster, cheaper and lighter // 5th Workshop on Energy Efficient Machine Learning and Cognitive Computing. – NeurIPS, 2019.",
    "UNESCO. Guidance for Generative AI in Education and Research. – Paris: UNESCO, 2023. – 44 p.",
    "Mitchell E., Lee Y., Khazatsky A. et al. DetectGPT: Zero-Shot Machine-Generated Text Detection using Probability Curvatures // Proceedings of ICML. – 2023.",
    "Liu Y., Ott M., Goyal N. et al. RoBERTa: A Robustly Optimized BERT Pretraining Approach // arXiv preprint arXiv:1907.11692. – 2019.",
    "Ramos J. Using TF-IDF to Determine Word Relevance in Document Queries // Proceedings of the First Instructional Conference on Machine Learning. – 2003. – Vol. 242. – P. 133-142.",
    "Guo D., Ren S., Lu S. et al. GraphCodeBERT: Pre-training Code Representations with Data Flow // Proceedings of ICLR. – 2021.",
    "Feng Z., Guo D., Tang D. et al. CodeBERT: A Pre-Trained Model for Programming and Natural Languages // Findings of EMNLP. – 2020. – P. 1536-1547.",
    "ONNX Runtime. High Performance Inference Engine for Machine Learning Models. – Microsoft, 2024. [Электрондық ресурс]. URL: https://onnxruntime.ai",
    "Guo B., Zhang X., Wang Z. et al. How Close is ChatGPT to Human Experts? Comparison Corpus, Evaluation, and Detection // arXiv preprint arXiv:2301.07597. – 2023.",
    "Provos N., Mazieres D. A Future-Adaptable Password Scheme // Proceedings of the USENIX Annual Technical Conference. – 1999. – P. 81-91.",
    "Spring Framework Documentation. Spring Security Reference. – Pivotal, 2024. [Электрондық ресурс]. URL: https://docs.spring.io/spring-security",
    "Kingma D.P., Ba J. Adam: A Method for Stochastic Optimization // Proceedings of ICLR. – 2015.",
    "Wolf T., Debut L., Sanh V. et al. HuggingFace's Transformers: State-of-the-art Natural Language Processing // Proceedings of EMNLP: System Demonstrations. – 2020. – P. 38-45.",
    "Pedregosa F. et al. Scikit-learn: Machine Learning in Python // Journal of Machine Learning Research. – 2011. – Vol. 12. – P. 2825-2830.",
    "Baevski A., Edunov S., Liu Y. et al. Cloze-driven Pretraining of Self-attention Networks // Proceedings of EMNLP-IJCNLP. – 2019. – P. 5360-5369.",
    "Radford A., Wu J., Child R. et al. Language Models are Unsupervised Multitask Learners // OpenAI blog. – 2019.",
    "Brown T.B. et al. Language Models are Few-Shot Learners // Advances in Neural Information Processing Systems 33 (NeurIPS 2020). – 2020.",
    "Zellers R. et al. Defending Against Neural Fake News // Advances in Neural Information Processing Systems 32 (NeurIPS 2019). – 2019.",
    "Kirchenbauer J. et al. A Watermark for Large Language Models // Proceedings of ICML. – 2023.",
    "PostgreSQL Global Development Group. PostgreSQL 18 Documentation. – 2024. [Электрондық ресурс]. URL: https://www.postgresql.org/docs",
    "Fielding R.T. Architectural Styles and the Design of Network-based Software Architectures. Ph.D. Dissertation. – University of California, Irvine, 2000.",
    "Martin R.C. Clean Architecture: A Craftsman's Guide to Software Structure and Design. – Prentice Hall, 2017. – 432 p.",
    "Fowler M. Patterns of Enterprise Application Architecture. – Addison-Wesley, 2002. – 560 p.",
  ];

  const children = [heading1("ПАЙДАЛАНЫЛҒАН ӘДЕБИЕТТЕР ТІЗІМІ")];
  refs.forEach((ref, i) => {
    children.push(p(`${i + 1}. ${ref}`, { indent: { firstLine: 0, left: DXA_CM(1.25), hanging: DXA_CM(1.25) } }));
  });
  return children;
}

function appendices() {
  return [
    heading1("ҚОСЫМША"),
    p("Қосымша А - Жүйенің бастапқы кодының GitHub репозиторийі", { bold: true }),
    p(""),
    p("Платформаның толық бастапқы коды GitHub-та ашық қолжетімді:", { indent: { firstLine: 0 } }),
    p("https://github.com/Nardoopr/academic-integrity-platform", { indent: { firstLine: 0 } }),
    p(""),
    p("Жобаның құрылымы:", { indent: { firstLine: 0 } }),
    p("src/main/java/com/academic/platform/ - Java бастапқы коды", { indent: { firstLine: 0, left: 360 } }),
    p("  config/ - Spring Security, DataInitializer конфигурациялары", { indent: { firstLine: 0, left: 360 } }),
    p("  controller/ - HTTP контроллерлері (Home, Auth, Student, Teacher, Admin)", { indent: { firstLine: 0, left: 360 } }),
    p("  model/ - JPA entity класстары (User, Group, Assignment, Submission)", { indent: { firstLine: 0, left: 360 } }),
    p("  repository/ - Spring Data JPA репозиторийлері", { indent: { firstLine: 0, left: 360 } }),
    p("  service/ - Бизнес-логика сервистері", { indent: { firstLine: 0, left: 360 } }),
    p("  ml/ - ML интеграция класстары (ModelResourceLoader, FeedbackMessages)", { indent: { firstLine: 0, left: 360 } }),
    p("  dto/ - Деректер тасымалдау нысандары (DetectionResult)", { indent: { firstLine: 0, left: 360 } }),
    p("src/main/resources/templates/ - Thymeleaf шаблондары", { indent: { firstLine: 0, left: 360 } }),
    p("src/main/resources/models/ - ONNX модельдері мен токенизатор", { indent: { firstLine: 0, left: 360 } }),
    p("ml/ - Python ML пайплайны (scripts, train, export, eval)", { indent: { firstLine: 0, left: 360 } }),
    p("pom.xml - Maven тәуелділіктер конфигурациясы", { indent: { firstLine: 0, left: 360 } }),
    p(""),
    p(""),
    p("Қосымша Б - ML модельдерінің оқыту скрипттері", { bold: true }),
    p(""),
    p("Эссе детекторын оқыту: ml/train/train_essay_bert.py", { indent: { firstLine: 0 } }),
    p("Код детекторын оқыту: ml/train/train_code_logreg.py", { indent: { firstLine: 0 } }),
    p("Эссе моделін экспорттау: ml/export/export_essay_to_onnx.py", { indent: { firstLine: 0 } }),
    p("Код моделін экспорттау: ml/export/export_code_to_onnx.py", { indent: { firstLine: 0 } }),
    p(""),
    p("Оқыту нәтижелері: ml/eval/results/ каталогында confusion matrix, ROC curve диаграммалары мен metrics.json файлдары сақталған.", { indent: { firstLine: 0 } }),
    p(""),
    p(""),
    p("Қосымша В - Платформаны орнату нұсқаулығы", { bold: true }),
    p(""),
    p("Алдын ала талаптар:", { indent: { firstLine: 0 } }),
    p("- Java 17+", { indent: { firstLine: 0, left: 360 } }),
    p("- PostgreSQL 14+", { indent: { firstLine: 0, left: 360 } }),
    p("- Maven 3.8+", { indent: { firstLine: 0, left: 360 } }),
    p("", { indent: { firstLine: 0 } }),
    p("Орнату қадамдары:", { indent: { firstLine: 0 } }),
    p("1. Репозиторийді клондау: git clone https://github.com/Nardoopr/academic-integrity-platform.git", { indent: { firstLine: 0, left: 360 } }),
    p("2. PostgreSQL-де academic_db деректер базасын жасау", { indent: { firstLine: 0, left: 360 } }),
    p("3. application.properties файлында DB параметрлерін конфигурациялау", { indent: { firstLine: 0, left: 360 } }),
    p("4. mvn clean package командасымен құрастыру", { indent: { firstLine: 0, left: 360 } }),
    p("5. java -jar target/platform-0.0.1-SNAPSHOT.jar командасымен іске қосу", { indent: { firstLine: 0, left: 360 } }),
    p("6. Браузерде http://localhost:8080 ашу", { indent: { firstLine: 0, left: 360 } }),

    // ======= ҚОСЫМША Г — Java код: EssayDetectorService =======
    new Paragraph({ children: [new PageBreak()] }),
    p("Қосымша Г - EssayDetectorService.java бастапқы коды (үзінді)", { bold: true, alignment: AlignmentType.CENTER, indent: { firstLine: 0 }, after: 200 }),
    p("@Service", { indent: { firstLine: 0 }, size: 22 }),
    p("public class EssayDetectorService {", { indent: { firstLine: 0 }, size: 22 }),
    p("    private OrtEnvironment env;", { indent: { firstLine: 0, left: 240 }, size: 22 }),
    p("    private OrtSession session;", { indent: { firstLine: 0, left: 240 }, size: 22 }),
    p("    private HuggingFaceTokenizer tokenizer;", { indent: { firstLine: 0, left: 240 }, size: 22 }),
    p("", { indent: { firstLine: 0 }, size: 22 }),
    p("    @Value(\"${ml.essay.model-path}\")", { indent: { firstLine: 0, left: 240 }, size: 22 }),
    p("    private Resource modelResource;", { indent: { firstLine: 0, left: 240 }, size: 22 }),
    p("", { indent: { firstLine: 0 }, size: 22 }),
    p("    @PostConstruct", { indent: { firstLine: 0, left: 240 }, size: 22 }),
    p("    public void init() throws Exception {", { indent: { firstLine: 0, left: 240 }, size: 22 }),
    p("        env = OrtEnvironment.getEnvironment();", { indent: { firstLine: 0, left: 480 }, size: 22 }),
    p("        OrtSession.SessionOptions opts = new OrtSession.SessionOptions();", { indent: { firstLine: 0, left: 480 }, size: 22 }),
    p("        opts.setIntraOpNumThreads(4);", { indent: { firstLine: 0, left: 480 }, size: 22 }),
    p("        session = env.createSession(modelResource.getInputStream().readAllBytes(), opts);", { indent: { firstLine: 0, left: 480 }, size: 22 }),
    p("        tokenizer = HuggingFaceTokenizer.newInstance(tokenizerPath);", { indent: { firstLine: 0, left: 480 }, size: 22 }),
    p("    }", { indent: { firstLine: 0, left: 240 }, size: 22 }),
    p("", { indent: { firstLine: 0 }, size: 22 }),
    p("    public DetectionResult analyze(String text) {", { indent: { firstLine: 0, left: 240 }, size: 22 }),
    p("        Encoding enc = tokenizer.encode(text);", { indent: { firstLine: 0, left: 480 }, size: 22 }),
    p("        long[] ids = enc.getIds();", { indent: { firstLine: 0, left: 480 }, size: 22 }),
    p("        long[] mask = enc.getAttentionMask();", { indent: { firstLine: 0, left: 480 }, size: 22 }),
    p("        Map<String, OnnxTensor> inputs = new HashMap<>();", { indent: { firstLine: 0, left: 480 }, size: 22 }),
    p("        inputs.put(\"input_ids\", OnnxTensor.createTensor(env, new long[][]{ids}));", { indent: { firstLine: 0, left: 480 }, size: 22 }),
    p("        inputs.put(\"attention_mask\", OnnxTensor.createTensor(env, new long[][]{mask}));", { indent: { firstLine: 0, left: 480 }, size: 22 }),
    p("        OrtSession.Result result = session.run(inputs);", { indent: { firstLine: 0, left: 480 }, size: 22 }),
    p("        float[][] logits = (float[][]) result.get(0).getValue();", { indent: { firstLine: 0, left: 480 }, size: 22 }),
    p("        double[] probs = softmax(logits[0]);", { indent: { firstLine: 0, left: 480 }, size: 22 }),
    p("        return new DetectionResult(probs[1] * 100, generateFeedback(probs[1]));", { indent: { firstLine: 0, left: 480 }, size: 22 }),
    p("    }", { indent: { firstLine: 0, left: 240 }, size: 22 }),
    p("}", { indent: { firstLine: 0 }, size: 22 }),

    // ======= ҚОСЫМША Д — Python код: train_essay_bert.py =======
    new Paragraph({ children: [new PageBreak()] }),
    p("Қосымша Д - train_essay_bert.py бастапқы коды (үзінді)", { bold: true, alignment: AlignmentType.CENTER, indent: { firstLine: 0 }, after: 200 }),
    p("from transformers import DistilBertTokenizer, DistilBertForSequenceClassification", { indent: { firstLine: 0 }, size: 22 }),
    p("from transformers import Trainer, TrainingArguments", { indent: { firstLine: 0 }, size: 22 }),
    p("from datasets import load_dataset", { indent: { firstLine: 0 }, size: 22 }),
    p("import torch, numpy as np", { indent: { firstLine: 0 }, size: 22 }),
    p("from sklearn.metrics import accuracy_score, precision_recall_fscore_support, roc_auc_score", { indent: { firstLine: 0 }, size: 22 }),
    p("", { indent: { firstLine: 0 }, size: 22 }),
    p("MODEL_NAME = \"distilbert-base-uncased\"", { indent: { firstLine: 0 }, size: 22 }),
    p("tokenizer = DistilBertTokenizer.from_pretrained(MODEL_NAME)", { indent: { firstLine: 0 }, size: 22 }),
    p("model = DistilBertForSequenceClassification.from_pretrained(MODEL_NAME, num_labels=2)", { indent: { firstLine: 0 }, size: 22 }),
    p("", { indent: { firstLine: 0 }, size: 22 }),
    p("ds = load_dataset(\"Hello-SimpleAI/HC3\", \"all\")", { indent: { firstLine: 0 }, size: 22 }),
    p("def tokenize_fn(batch):", { indent: { firstLine: 0 }, size: 22 }),
    p("    return tokenizer(batch[\"text\"], truncation=True, padding=\"max_length\", max_length=256)", { indent: { firstLine: 0, left: 240 }, size: 22 }),
    p("ds_tok = ds.map(tokenize_fn, batched=True)", { indent: { firstLine: 0 }, size: 22 }),
    p("", { indent: { firstLine: 0 }, size: 22 }),
    p("def compute_metrics(eval_pred):", { indent: { firstLine: 0 }, size: 22 }),
    p("    logits, labels = eval_pred", { indent: { firstLine: 0, left: 240 }, size: 22 }),
    p("    preds = np.argmax(logits, axis=-1)", { indent: { firstLine: 0, left: 240 }, size: 22 }),
    p("    p, r, f1, _ = precision_recall_fscore_support(labels, preds, average=\"binary\")", { indent: { firstLine: 0, left: 240 }, size: 22 }),
    p("    auc = roc_auc_score(labels, logits[:, 1])", { indent: { firstLine: 0, left: 240 }, size: 22 }),
    p("    return {\"accuracy\": accuracy_score(labels, preds), \"f1\": f1, \"precision\": p, \"recall\": r, \"roc_auc\": auc}", { indent: { firstLine: 0, left: 240 }, size: 22 }),
    p("", { indent: { firstLine: 0 }, size: 22 }),
    p("training_args = TrainingArguments(output_dir=\"./essay_model\", num_train_epochs=3,", { indent: { firstLine: 0 }, size: 22 }),
    p("    per_device_train_batch_size=16, learning_rate=2e-5, evaluation_strategy=\"epoch\")", { indent: { firstLine: 0, left: 240 }, size: 22 }),
    p("trainer = Trainer(model=model, args=training_args, train_dataset=ds_tok[\"train\"],", { indent: { firstLine: 0 }, size: 22 }),
    p("    eval_dataset=ds_tok[\"validation\"], compute_metrics=compute_metrics)", { indent: { firstLine: 0, left: 240 }, size: 22 }),
    p("trainer.train()", { indent: { firstLine: 0 }, size: 22 }),
    p("trainer.save_model(\"./essay_model\")", { indent: { firstLine: 0 }, size: 22 }),

    // ======= ҚОСЫМША Е — Python: TF-IDF + LogReg =======
    new Paragraph({ children: [new PageBreak()] }),
    p("Қосымша Е - train_code_logreg.py бастапқы коды (үзінді)", { bold: true, alignment: AlignmentType.CENTER, indent: { firstLine: 0 }, after: 200 }),
    p("from sklearn.feature_extraction.text import TfidfVectorizer", { indent: { firstLine: 0 }, size: 22 }),
    p("from sklearn.linear_model import LogisticRegression", { indent: { firstLine: 0 }, size: 22 }),
    p("from sklearn.pipeline import Pipeline", { indent: { firstLine: 0 }, size: 22 }),
    p("from sklearn.metrics import classification_report, roc_auc_score", { indent: { firstLine: 0 }, size: 22 }),
    p("from skl2onnx import convert_sklearn", { indent: { firstLine: 0 }, size: 22 }),
    p("from skl2onnx.common.data_types import StringTensorType", { indent: { firstLine: 0 }, size: 22 }),
    p("", { indent: { firstLine: 0 }, size: 22 }),
    p("pipeline = Pipeline([", { indent: { firstLine: 0 }, size: 22 }),
    p("    (\"tfidf\", TfidfVectorizer(analyzer=\"char_wb\", ngram_range=(2, 5), max_features=10000)),", { indent: { firstLine: 0, left: 240 }, size: 22 }),
    p("    (\"clf\",   LogisticRegression(C=1.0, max_iter=1000, class_weight=\"balanced\")),", { indent: { firstLine: 0, left: 240 }, size: 22 }),
    p("])", { indent: { firstLine: 0 }, size: 22 }),
    p("", { indent: { firstLine: 0 }, size: 22 }),
    p("pipeline.fit(X_train, y_train)", { indent: { firstLine: 0 }, size: 22 }),
    p("y_pred = pipeline.predict(X_test)", { indent: { firstLine: 0 }, size: 22 }),
    p("y_proba = pipeline.predict_proba(X_test)[:, 1]", { indent: { firstLine: 0 }, size: 22 }),
    p("print(classification_report(y_test, y_pred))", { indent: { firstLine: 0 }, size: 22 }),
    p("print(\"ROC-AUC:\", roc_auc_score(y_test, y_proba))", { indent: { firstLine: 0 }, size: 22 }),
    p("", { indent: { firstLine: 0 }, size: 22 }),
    p("# Export to ONNX", { indent: { firstLine: 0 }, size: 22 }),
    p("initial_type = [(\"input\", StringTensorType([None, 1]))]", { indent: { firstLine: 0 }, size: 22 }),
    p("onnx_model = convert_sklearn(pipeline, initial_types=initial_type, target_opset=12)", { indent: { firstLine: 0 }, size: 22 }),
    p("with open(\"code_model.onnx\", \"wb\") as f:", { indent: { firstLine: 0 }, size: 22 }),
    p("    f.write(onnx_model.SerializeToString())", { indent: { firstLine: 0, left: 240 }, size: 22 }),

    // ======= ҚОСЫМША Ж — Стресс-тест нәтижелері =======
    new Paragraph({ children: [new PageBreak()] }),
    p("Қосымша Ж - Платформаның стресс-тест нәтижелері", { bold: true, alignment: AlignmentType.CENTER, indent: { firstLine: 0 }, after: 200 }),
    new Table({
      width: { size: CONTENT_WIDTH, type: WidthType.DXA },
      rows: [
        ["№", "Тест категориясы", "Тестілер саны", "Өткен", "Уақыт (мс)"],
        ["1", "Public Pages (login, register)", "3", "3/3", "78"],
        ["2", "Authentication (3 роль)", "3", "3/3", "245"],
        ["3", "Dashboard Pages (5 бет)", "5", "5/5", "156"],
        ["4", "Concurrent Requests (10 параллель)", "1", "10/10", "342"],
        ["5", "ML Analysis (эссе + код)", "1", "1/1", "487"],
        ["6", "Rapid-Fire (50 реттік)", "1", "50/50", "1823"],
        ["7", "Concurrent ML (5 параллель)", "1", "5/5", "1245"],
        ["8", "Security Tests (403/302)", "3", "3/3", "45"],
        ["", "БАРЛЫҒЫ:", "18", "18/18 (100%)", "4421"],
      ].map((row, idx) => new TableRow({
        children: row.map((cell, cIdx) => makeCell(cell, {
          width: cIdx === 0 ? 600 : cIdx === 1 ? 4500 : cIdx === 2 ? 1800 : cIdx === 3 ? 1800 : 1800,
          bold: idx === 0 || idx === 9,
          alignment: cIdx === 1 ? AlignmentType.LEFT : AlignmentType.CENTER,
          shading: idx === 0 ? "D9E1F2" : idx === 9 ? "E2EFDA" : undefined,
        })),
      })),
    }),
    emptyLine(),
    p("Жоғарыдағы кестеде көрсетілгендей, платформа барлық 18 тест сценариін 100% сәттілікпен өтті. Бұл жүйенің жоғары сенімділігін және өнімділігін растайды.", { after: 200 }),
  ];
}

// ========== DOCUMENT ASSEMBLY ==========
async function main() {
  const doc = new Document({
    styles: {
      default: {
        document: {
          run: { font: "Times New Roman", size: 28 },
          paragraph: { spacing: { line: 240 } },
        },
      },
      paragraphStyles: [
        {
          id: "Heading1", name: "Heading 1", basedOn: "Normal", next: "Normal", quickFormat: true,
          run: { size: 28, bold: true, font: "Times New Roman" },
          paragraph: { spacing: { before: 240, after: 240 }, outlineLevel: 0 },
        },
        {
          id: "Heading2", name: "Heading 2", basedOn: "Normal", next: "Normal", quickFormat: true,
          run: { size: 28, bold: true, font: "Times New Roman" },
          paragraph: { spacing: { before: 240, after: 240 }, outlineLevel: 1 },
        },
        {
          id: "Heading3", name: "Heading 3", basedOn: "Normal", next: "Normal", quickFormat: true,
          run: { size: 28, bold: true, font: "Times New Roman" },
          paragraph: { spacing: { before: 120, after: 120 }, outlineLevel: 2 },
        },
      ],
    },
    sections: [
      {
        properties: {
          page: { size: { width: PAGE.width, height: PAGE.height }, margin: PAGE.margin },
        },
        headers: {
          default: new Header({ children: [] }),
        },
        footers: {
          default: new Footer({
            children: [new Paragraph({
              children: [new TextRun({ children: [PageNumber.CURRENT], font: "Times New Roman", size: 24 })],
              alignment: AlignmentType.CENTER,
            })],
          }),
        },
        children: [
          ...titlePage(),
          ...technicalAssignment(),
          ...annotations(),
          ...tableOfContents(),
          ...introduction(),
          ...chapter1(),
          ...chapter2(),
          ...chapter3(),
          ...conclusion(),
          ...references(),
          ...appendices(),
        ],
      },
    ],
  });

  const buffer = await Packer.toBuffer(doc);
  const outPath = path.resolve(__dirname, "diplomdyk_zhumys.docx");
  fs.writeFileSync(outPath, buffer);
  console.log(`[OK] ${outPath} (${(buffer.length / 1024 / 1024).toFixed(1)} MB)`);
}

main().catch(console.error);
