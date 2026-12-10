/* Run with Playwright installed. Set CHROMIUM_PATH to use a system browser. */
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const http = require("node:http");
const { pathToFileURL } = require("node:url");
const { chromium } = require("playwright");
const root = path.resolve(__dirname, "..");
const essay =
  "The number of visitors have increased over the last year. More students use the library every week because it offers a quiet space to study.";
const quote = "The number of visitors have increased";
const criteria = Object.fromEntries(
  [
    "taskResponse",
    "coherenceCohesion",
    "lexicalResource",
    "grammarAccuracy",
  ].map((k) => [
    k,
    {
      band: 6,
      reason: "The draft includes a comparison.",
      strength: "Clear topic.",
      improvement: "Develop one example.",
      quote: "",
    },
  ]),
);
async function main() {
  const server = http.createServer(async (req, res) => {
    let p = new URL(req.url, "http://localhost").pathname;
    if (p.endsWith("/")) p += "index.html";
    const file = path.resolve(root, "." + p);
    if (!file.startsWith(root + path.sep)) {
      res.writeHead(403).end();
      return;
    }
    try {
      const data = await fs.readFile(file);
      const type = {
        ".js": "application/javascript",
        ".css": "text/css",
        ".html": "text/html",
        ".svg": "image/svg+xml",
      }[path.extname(file)];
      res
        .writeHead(200, { "Content-Type": type || "application/octet-stream" })
        .end(data);
    } catch {
      res.writeHead(404).end();
    }
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  let browser;
  try {
    browser = await chromium.launch({
      executablePath: process.env.CHROMIUM_PATH || undefined,
      headless: true,
      args: ["--no-sandbox"],
    });
    const page = await browser.newPage();
    const errors = [],
      calls = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("dialog", (dialog) => dialog.accept());
    await page.route("https://fonts.**", (r) => r.abort());
    const localHome = pathToFileURL(path.join(root, "index.html")).href;
    await page.goto(localHome);
    await page.locator(".hero-actions a").first().click();
    await page.waitForURL("**/amike/index.html");
    await page.locator("#draft").fill(essay);
    assert.match(await page.locator("#count").textContent(), /[1-9]\d* words/);
    assert.equal(await page.locator(".workspace").evaluate(el => getComputedStyle(el).display), "grid");
    await page.locator("#archive").click();
    await page.reload();
    assert.equal(await page.locator(".entry").count(), 1);
    await page.locator(".brand").click();
    await page.getByRole("link", {name:"Research project"}).click();
    await page.waitForURL(localHome);
    await page.route("**/api/coach", async (r) => {
      const body = r.request().postDataJSON();
      calls.push(body);
      const data =
        body.action === "challenge"
          ? {
              kind: "challenge",
              decision: "upheld",
              explanation: "The subject is singular.",
            }
          : body.action === "question"
            ? {
                kind: "question",
                answer: "Compare two figures.",
                nextStep: "Choose a group.",
              }
            : {
                kind: "assessment",
                overall: 6,
                criteria,
                issues: body.essay.includes(quote)
                  ? [
                      {
                        quote,
                        criterion: "grammarAccuracy",
                        explanation: "Check subject–verb agreement.",
                      },
                    ]
                  : [],
                message: "Practice estimate.",
                nextStep: "Review your evidence.",
              };
      await r.fulfill({ json: data });
    });
    const home = "http://127.0.0.1:" + server.address().port + "/";
    await page.goto(home);
    await page.locator("#feedbackFab").click();
    assert.deepEqual(errors, []);
    await page.locator("#suggestion").waitFor({ timeout: 3000 });
    await page.keyboard.press("Escape");
    await page.locator('[data-condition="assisted"]').click();
    assert.match(await page.locator("#conditionPanel").innerText(), /23/);
    await page.locator('[data-zone="red"]').click();
    assert.match(
      await page.locator("#zoneDetailTitle").innerText(),
      /outsource/,
    );
    await page.locator('[data-essay-tab="template"]').click();
    assert.ok(await page.locator('[data-essay-panel="template"]').isVisible());
    const broken = await page
      .locator('a[href^="#"]')
      .evaluateAll((links) =>
        links
          .filter((a) => !document.getElementById(a.hash.slice(1)))
          .map((a) => a.hash),
      );
    assert.deepEqual(broken, []);
    await page.goto(home + "#scribe-ai");
    await page.reload();
    await page.waitForURL("**/amike/index.html");
    await page.locator("#draft").fill(essay);
    await page.reload();
    assert.equal(await page.locator("#draft").inputValue(), essay);
    await page.locator("#submit").click();
    await page.locator("a.mark").first().click();
    assert.match(page.url(), /#note-0$/);
    await page
      .getByText("Challenge this feedback", { exact: true })
      .first()
      .click();
    await page.locator(".objection").fill("What is the subject here?");
    await page.getByText("Ask for a second look").click();
    await page.getByText(/Second look · upheld/).waitFor();
    await page.getByText("Revise this response").click();
    await page
      .locator("#draft")
      .fill(essay + " I would compare weekdays and weekends.");
    await page.locator("#archive").click();
    assert.equal(await page.locator(".entry").count(), 2);
    const download = page.waitForEvent("download");
    await page.locator("#export").click();
    assert.equal(
      (await download).suggestedFilename(),
      "amike-writing-history.json",
    );
    await page.locator("#mode").selectOption("mock");
    assert.ok(await page.locator("#source table").isVisible());
    await page.locator("#draft").fill(essay);
    await page.locator("#skill").selectOption("task2");
    await page.locator("#draft").fill(essay);
    await page.locator("#submit").click();
    await page.getByText(/Estimated mock band: 6.0/).waitFor();
    assert.ok(
      calls.some((p) => p.action === "assess-task1" && p.task.includes("510")),
    );
    await page.setViewportSize({ width: 375, height: 780 });
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    assert.deepEqual(errors, []);
    console.log(
      "PASS: research page, old QR link, responsive studio, local history, export, linked comments, challenge, revision and two-task mock with simulated AI.",
    );
  } finally {
    if (browser) await browser.close();
    server.close();
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
