const puppeteer = require("puppeteer");
const path = require("path");
const fs = require("fs");

const BASE = "http://localhost:8080";
const DIR = path.resolve(__dirname, "screenshots");

async function login(page, email, password) {
  await page.goto(`${BASE}/login`, { waitUntil: "networkidle0" });
  // Clear any existing values
  await page.$eval('input[type="email"]', el => el.value = '');
  await page.$eval('input[type="password"]', el => el.value = '');
  await page.type('input[type="email"]', email);
  await page.type('input[type="password"]', password);
  await Promise.all([
    page.waitForNavigation({ waitUntil: "networkidle0" }),
    page.click('button[type="submit"]'),
  ]);
  console.log(`  Logged in as ${email}, URL: ${page.url()}`);
}

async function run() {
  if (!fs.existsSync(DIR)) fs.mkdirSync(DIR, { recursive: true });

  const browser = await puppeteer.launch({
    headless: true,
    args: ["--no-sandbox", "--disable-setuid-sandbox"],
  });

  // ========= PUBLIC PAGES =========
  console.log("--- Public pages ---");
  const page1 = await browser.newPage();
  await page1.setViewport({ width: 1400, height: 900 });

  await page1.goto(`${BASE}/login`, { waitUntil: "networkidle0" });
  await page1.screenshot({ path: path.join(DIR, "01_login.png") });
  console.log("[OK] 01_login.png");

  await page1.goto(`${BASE}/register`, { waitUntil: "networkidle0" });
  await page1.screenshot({ path: path.join(DIR, "02_register.png") });
  console.log("[OK] 02_register.png");
  await page1.close();

  // ========= STUDENT =========
  console.log("--- Student pages ---");
  const page2 = await browser.newPage();
  await page2.setViewport({ width: 1400, height: 900 });
  await login(page2, "student@test.com", "student123");

  await page2.screenshot({ path: path.join(DIR, "03_student_dashboard.png") });
  console.log("[OK] 03_student_dashboard.png");

  await page2.goto(`${BASE}/student/profile`, { waitUntil: "networkidle0" });
  await page2.screenshot({ path: path.join(DIR, "04_student_profile.png"), fullPage: true });
  console.log("[OK] 04_student_profile.png");

  await page2.close();

  // ========= CREATE NEW ASSIGNMENT (teacher), then screenshot submit form (student) =========
  console.log("--- Create assignment + submit form ---");
  const pageT = await browser.newPage();
  await pageT.setViewport({ width: 1400, height: 900 });
  await login(pageT, "teacher@test.com", "teacher123");
  // Fill in new assignment form
  await pageT.type('input[placeholder="Например: Essay on Climate Change"]', 'Screenshot Test Assignment');
  await pageT.type('textarea[placeholder="Инструкции для студентов..."]', 'Write a short essay about technology.');
  await pageT.type('input[placeholder="English / Python Programming"]', 'Test Subject');
  // Set deadline to tomorrow
  const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 16);
  await pageT.$eval('input[type="datetime-local"]', (el, val) => el.value = val, tomorrow);
  // Submit the form
  const createBtn = await pageT.$('button.btn-primary[type="submit"]');
  if (createBtn) {
    await createBtn.click();
    await new Promise(r => setTimeout(r, 3000));
    console.log("  Created new assignment, URL:", pageT.url());
  }
  await pageT.close();

  // Now login as student and go to submit page for the new assignment
  const pageS = await browser.newPage();
  await pageS.setViewport({ width: 1400, height: 900 });
  await login(pageS, "student@test.com", "student123");
  // Find the newest assignment (highest ID)
  const links = await pageS.$$eval('a[href*="/student/submit/"]', els => els.map(e => e.href));
  if (links.length > 0) {
    const lastLink = links[links.length - 1];
    await pageS.goto(lastLink, { waitUntil: "networkidle0" });
    const hasForm = await pageS.$('textarea[name="content"]');
    if (hasForm) {
      await pageS.screenshot({ path: path.join(DIR, "05_student_submit.png") });
      console.log("[OK] 05_student_submit.png (new assignment)");
    } else {
      console.log("[SKIP] 05_student_submit.png - no form found");
    }
  }
  await pageS.close();

  // ========= TEACHER =========
  console.log("--- Teacher pages ---");
  const page3 = await browser.newPage();
  await page3.setViewport({ width: 1400, height: 900 });
  await login(page3, "teacher@test.com", "teacher123");

  await page3.screenshot({ path: path.join(DIR, "06_teacher_dashboard.png") });
  console.log("[OK] 06_teacher_dashboard.png");

  await page3.goto(`${BASE}/teacher/assignment/2/submissions`, { waitUntil: "networkidle0" });
  await page3.screenshot({ path: path.join(DIR, "07_teacher_submissions.png") });
  console.log("[OK] 07_teacher_submissions.png");

  // Expand first accordion
  const btn = await page3.$('.accordion-button');
  if (btn) {
    await btn.click();
    await new Promise(r => setTimeout(r, 500));
    await page3.screenshot({ path: path.join(DIR, "08_teacher_ml_expanded.png"), fullPage: true });
    console.log("[OK] 08_teacher_ml_expanded.png");
  }
  await page3.close();

  // ========= ADMIN =========
  console.log("--- Admin pages ---");
  const page4 = await browser.newPage();
  await page4.setViewport({ width: 1400, height: 900 });
  await login(page4, "admin@platform.com", "admin123");

  await page4.screenshot({ path: path.join(DIR, "09_admin_dashboard.png"), fullPage: true });
  console.log("[OK] 09_admin_dashboard.png");
  await page4.close();

  await browser.close();
  console.log("\nAll screenshots saved to:", DIR);
}

run().catch(e => { console.error(e); process.exit(1); });
