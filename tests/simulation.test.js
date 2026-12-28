// Runs the Apps Script files locally against a fake Google Sheet: `node --test`
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const FILES = ["Config", "Validate", "Make", "Sheets", "Main", "Tests"];
const SOURCE = FILES
  .map(name => fs.readFileSync(path.join(__dirname, "..", `${name}.js`), "utf8"))
  .join("\n;\n");

const HEADERS = ["Horodateur", "Nom complet", "Email", "Poste", "Langue / Language", "Années d'expérience", "Statut", "Traité le"];

function application({ email = "a@example.com", position = "Dev", experience = 3, status = "" } = {}) {
  return ["", "Nom", email, position, "FR", experience, status, ""];
}

/**
 * respond(payload, callNumber) returns the HTTP code Make answers, or throws like a network failure.
 */
function simulate(rows, { url = "https://make.test/hook", respond = () => 200 } = {}) {
  const data = {
    Candidatures: [HEADERS, ...rows],
    Postes: [
      ["Poste", "Statut", "Expérience min", "Recruteur"],
      ["Dev", "Ouvert", 2, "r@example.com"],
      ["Stage", "Ouvert", 0, "r@example.com"],
      ["Ancien", "Fermé", 0, "r@example.com"]
    ],
    Journal: [["Date", "ID", "Erreur"]],
    "Exécutions": [["Date"]]
  };
  const sim = { data, url, respond, calls: 0, sent: [], clock: 0, onSent: () => {} };

  const sheet = name => data[name] && {
    getDataRange: () => ({ getValues: () => data[name].map(row => [...row]) }),
    getLastRow: () => data[name].length,
    appendRow: row => data[name].push([...row]),
    getRange: (row, column) => ({
      setValues: values => values.forEach((line, i) => {
        data[name][row - 1 + i] ??= [];
        line.forEach((value, j) => { data[name][row - 1 + i][column - 1 + j] = value; });
      })
    })
  };

  class FakeDate extends Date {
    static now() { return sim.clock; }
  }

  const context = vm.createContext({
    console: { log() {} },
    Date: FakeDate,
    SpreadsheetApp: { flush() {}, getActiveSpreadsheet: () => ({ getSheetByName: sheet }) },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: () => sim.url }) },
    Utilities: { sleep(ms) { sim.clock += ms; } },
    UrlFetchApp: {
      fetch(target, options) {
        sim.calls++;
        if (!target) throw new Error("Invalid argument: url");
        const payload = JSON.parse(options.payload);
        const code = sim.respond(payload, sim.calls);
        if (code < 300) {
          sim.sent.push(payload);
          sim.onSent(payload);
        }
        return { getResponseCode: () => code };
      }
    }
  });
  vm.runInContext(SOURCE, context);

  sim.context = context;
  sim.run = () => context.processApplications();
  sim.statuses = () => data.Candidatures.slice(1).map(row => row[6]);
  sim.journal = () => data.Journal.slice(1).map(row => row[2]);
  return sim;
}

test("nominal run: every decision", () => {
  const sim = simulate([
    application(),
    application({ email: " A@example.com " }),
    application({ email: "b@example.com", experience: 1 }),
    application({ email: "" }),
    application({ email: "c@example.com", position: "Inconnu" }),
    application({ email: "d@example.com", position: "Ancien" })
  ]);
  sim.run();
  assert.deepEqual(sim.statuses(), ["Qualifié", "Doublon", "À examiner", "Email manquant", "Poste inconnu (Inconnu)", "Poste fermé"]);
  assert.equal(sim.sent.length, 3);
  assert.equal(sim.journal().length, 2);
  assert.deepEqual(sim.data["Exécutions"][1].slice(2), [6, 1, 1, 1, 1, 2]);
  sim.run();
  assert.equal(sim.sent.length, 3, "a second run sends nothing again");
});

for (const [label, failure] of [
  ["HTTP 503", () => 503],
  ["HTTP 404", () => 404],
  ["network failure", () => { throw new Error("DNS error"); }]
]) {
  test(`${label}: the application waits, then is sent once Make is back`, () => {
    const sim = simulate([application(), application()], { respond: failure });
    sim.run();
    sim.run();
    assert.deepEqual(sim.statuses(), ["En attente d'envoi", "Doublon"]);
    assert.equal(sim.journal().length, 1, "one alert, not one per hour");
    sim.respond = () => 200;
    sim.run();
    assert.deepEqual(sim.statuses(), ["Qualifié", "Doublon"]);
    assert.equal(sim.sent.length, 1);
  });
}

test("a send lost by the previous version does not make a new application a duplicate", () => {
  const sim = simulate([application({ status: "Envoi Make échoué après 3 tentatives ( HTTP 503 )" }), application()]);
  sim.run();
  assert.equal(sim.statuses()[1], "Qualifié");
});

test("missing webhook URL: clear error, nothing touched", () => {
  const sim = simulate([application()], { url: null });
  assert.throws(() => sim.run(), /MAKE_WEBHOOK_URL/);
  assert.deepEqual(sim.statuses(), [""]);
  assert.equal(sim.calls, 0);
});

test("experience written as text", () => {
  const values = ["3 ans", "2,5 années", "1 an", "6 mois", "", "beaucoup"];
  const sim = simulate(values.map((experience, i) => application({ email: `p${i}@example.com`, experience })));
  sim.run();
  assert.deepEqual(sim.statuses(), ["Qualifié", "Qualifié", "À examiner", "À examiner", "À examiner", "À examiner"]);
  assert.equal(sim.journal().length, 3, "the three unreadable values are reported");
  assert.equal(sim.sent.length, 6);
});

test("a position without minimum does not need a readable experience", () => {
  const sim = simulate([application({ position: "Stage", experience: "" })]);
  sim.run();
  assert.deepEqual(sim.statuses(), ["Qualifié"]);
  assert.equal(sim.journal().length, 0);
});

test("each status is saved before the next send", () => {
  const sim = simulate([application(), application({ email: "b@example.com" })]);
  let firstStatus;
  sim.onSent = payload => { if (payload.email === "b@example.com") firstStatus = sim.statuses()[0]; };
  sim.run();
  assert.equal(firstStatus, "Qualifié");
});

test("long run: stops before the Apps Script limit and resumes later", () => {
  const rows = Array.from({ length: 200 }, (_, i) => application({ email: `p${i}@example.com` }));
  const sim = simulate(rows, { respond: () => { sim.clock += 5000; return 200; } });
  sim.run();
  assert.ok(sim.clock < 6 * 60 * 1000);
  assert.ok(sim.statuses().includes(""));
  assert.equal(sim.data["Exécutions"].length, 2, "metrics are still written");
  for (let i = 0; i < 5; i++) sim.run();
  assert.equal(sim.sent.length, 200);
});

test("a numeric email cell does not block the other applications", () => {
  const sim = simulate([application({ email: 612345678 }), application()]);
  sim.run();
  assert.deepEqual(sim.statuses(), ["Email invalide (6***)", "Qualifié"]);
});

test("the Apps Script test functions run", () => {
  const sim = simulate([application()]);
  for (const name of ["testMask", "testReading", "testColumns", "testPositions", "testValidation", "testCandidates", "testQualify", "testDuplicate", "testCountOutcomes"]) {
    assert.doesNotThrow(() => sim.context[name](), name);
  }
});

test("text typed by a candidate cannot carry HTML into the emails", () => {
  const row = application({ experience: "3 ans" });
  row[1] = `<a href="https://evil.test">Gagné</a>\n${"x".repeat(500)}`;
  const sim = simulate([row]);
  sim.run();
  const [payload] = sim.sent;
  assert.doesNotMatch(payload.name, /[<>\n]/);
  assert.ok(payload.name.length <= 100);
  assert.equal(payload.experience, "3 ans");
});

test("a numeric experience stays a number for Make", () => {
  const sim = simulate([application({ experience: 3 })]);
  sim.run();
  assert.equal(sim.sent[0].experience, 3);
});
