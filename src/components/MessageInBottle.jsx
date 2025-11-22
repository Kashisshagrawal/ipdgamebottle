import { useMemo, useRef, useState } from "react";
import Editor from "@monaco-editor/react";

/* -------------------------
   Helper: escape RegExp
   ------------------------- */
function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/* -------------------------
   Evaluate/Simulate a print arg
   Handles simple concatenation using + and string literals and a single variable
   e.g. "Hi " + msg + "!"
   ------------------------- */
function evalPrintExpression(expr, varName, inputValue) {
  // split by + (naive, but fine for typical student code)
  const parts = expr.split(/\+/).map((p) => p.trim());
  const resultParts = parts.map((p) => {
    // string literal "..."
    const literalMatch = p.match(/^"([^"]*)"$/);
    if (literalMatch) return literalMatch[1];
    // variable (exact match)
    if (p === varName) return inputValue;
    // parentheses wrapping
    const p2 = p.replace(/^\(|\)$/g, "");
    if (p2 === varName) return inputValue;
    // fallback: remove quotes if present
    const fallback = p.replace(/^"|"$/g, "");
    return fallback;
  });
  return resultParts.join("");
}

/* -------------------------
   Validate & simulate code
   - checks Scanner creation
   - checks nextLine assignment into a String variable
   - finds first System.out.print/println and computes stdout (simple simulation)
   Returns: { ok, hint, stdin, stdout, printed, varName }
   ------------------------- */
function validateAndSimulate(code) {
  const inputString = "hello ocean";
  const src = (code || "").trim();

  if (!src) {
    return { ok: false, hint: "Type your code in the editor.", stdin: inputString, stdout: "", printed: false };
  }

  // 1) Scanner creation
  const scannerRegex = /Scanner\s+([A-Za-z_]\w*)\s*=\s*new\s+Scanner\s*\(\s*System\.in\s*\)\s*;/;
  const scannerMatch = src.match(scannerRegex);
  if (!scannerMatch) {
    // If they used new Scanner(...) but not System.in
    if (/new\s+Scanner\s*\(/.test(src)) {
      return { ok: false, hint: "Create Scanner from System.in: new Scanner(System.in);", stdin: inputString, stdout: "", printed: false };
    }
    return { ok: false, hint: "Instantiate a Scanner: Scanner sc = new Scanner(System.in);", stdin: inputString, stdout: "", printed: false };
  }
  const scanVar = scannerMatch[1];

  // 2) nextLine assignment
  const stringDeclAssign = new RegExp(`String\\s+([A-Za-z_]\\w*)\\s*=\\s*${escapeRegExp(scanVar)}\\s*\\.\\s*nextLine\\s*\\(\\s*\\)\\s*;`);
  const stringAssign = new RegExp(`([A-Za-z_]\\w*)\\s*=\\s*${escapeRegExp(scanVar)}\\s*\\.\\s*nextLine\\s*\\(\\s*\\)\\s*;`);

  let varName = null;
  const declMatch = src.match(stringDeclAssign);
  const assignMatch = src.match(stringAssign);

  if (declMatch) varName = declMatch[1];
  else if (assignMatch) varName = assignMatch[1];
  else {
    // used nextLine? maybe they did sc.nextLine(); without storing
    if (new RegExp(`${escapeRegExp(scanVar)}\\s*\\.\\s*nextLine\\s*\\(`).test(src)) {
      return { ok: false, hint: "Store the result of nextLine() into a String variable, e.g., String msg = sc.nextLine();", stdin: inputString, stdout: "", printed: false };
    }
    // used next() incorrectly?
    if (new RegExp(`${escapeRegExp(scanVar)}\\s*\\.\\s*next\\s*\\(`).test(src)) {
      return { ok: false, hint: "Use nextLine() (the input has a space).", stdin: inputString, stdout: "", printed: false };
    }
    return { ok: false, hint: "Read input using nextLine(): String msg = sc.nextLine();", stdin: inputString, stdout: "", printed: false };
  }

  // 3) Find print statements
  const printRegex = /System\.out\.(?:println|print)\s*\(\s*([^)]*?)\s*\)\s*;/g;
  let m;
  let stdout = "";
  let printed = false;
  let printedValue = null;

  while ((m = printRegex.exec(src)) !== null) {
    const arg = m[1].trim();
    if (!arg) continue;

    // if argument is the variable exactly
    if (arg === varName) {
      printedValue = inputString;
    } else {
      // if argument is a string literal
      const lit = arg.match(/^"([^"]*)"$/);
      if (lit) {
        printedValue = lit[1];
      } else {
        // attempt to evaluate simple concatenations "Hi " + var + "!"
        printedValue = evalPrintExpression(arg, varName, inputString);
      }
    }

    printed = true;
    stdout = printedValue ?? "";
    break; // only simulate first print
  }

  // Determine success
  if (!printed) {
    return { ok: false, hint: "You read the input, but didn't print it. Use System.out.println(variable);", stdin: inputString, stdout: "", printed: false, varName };
  }

  // Success if printed output includes the input string (sane check)
  const ok = stdout.includes(inputString);

  if (ok) {
    return { ok: true, hint: "Perfect — you read input and printed it!", stdin: inputString, stdout, printed: true, varName };
  } else {
    return { ok: false, hint: `Your program printed: "${stdout}" — make sure you print the input value (${inputString}).`, stdin: inputString, stdout, printed: true, varName };
  }
}

/* -------------------------
   Bottle SVG (keeps UI friendly)
   ------------------------- */
function BottleSVG() {
  return (
    <svg width="84" height="84" viewBox="0 0 84 84" xmlns="http://www.w3.org/2000/svg" aria-label="floating bottle">
      <g transform="rotate(-12 42 42)">
        <rect x="34" y="8" width="16" height="10" rx="2" fill="#a16207" />
        <rect x="31" y="16" width="22" height="10" rx="4" fill="#7dd3fc" stroke="#0ea5e9" strokeWidth="2"/>
        <rect x="24" y="24" width="36" height="40" rx="10" fill="#bae6fd" stroke="#0284c7" strokeWidth="2"/>
        <rect x="30" y="34" width="24" height="20" rx="3" fill="#fff7ed" stroke="#fed7aa" strokeWidth="1.5"/>
        <rect x="26" y="28" width="6" height="30" rx="3" fill="#e0f2fe" opacity="0.8"/>
      </g>
    </svg>
  );
}

/* -------------------------
   Component
   ------------------------- */
export default function MessageInBottle({ awardXp = 10 }) {
  const [code, setCode] = useState("");
  const [feedback, setFeedback] = useState("");
  const [xp, setXp] = useState(0);
  const [sent, setSent] = useState(false);
  const [consoleData, setConsoleData] = useState({ stdin: "hello ocean", stdout: "", logs: [] });
  const [activeConsoleTab, setActiveConsoleTab] = useState("output"); // "output" or "logs"

  const starter = useMemo(
    () =>
`// Goal: Read one line from stdin (provided: hello ocean) using Scanner + nextLine()
// Store it in a String and print it.
// Example:
Scanner sc = new Scanner(System.in);
String msg = sc.nextLine();
System.out.println(msg);
`,
    []
  );

  function handleSend() {
    const result = validateAndSimulate(code);
    setFeedback(result.hint);
    setConsoleData({ stdin: result.stdin, stdout: result.stdout || "", logs: [result.hint] });

    if (result.ok) {
      setXp((x) => x + awardXp);
      setSent(false);
      requestAnimationFrame(() => setSent(true));
    } else {
      setSent(false);
    }
  }

  function handleReset() {
    setCode("");
    setFeedback("");
    setSent(false);
    setConsoleData({ stdin: "hello ocean", stdout: "", logs: [] });
  }

  return (
    <div className="game-grid">
      {/* Mission */}
      <section className="card glass">
        <div className="row between">
          <div>
            <h2 className="card-title">Mission</h2>
            <p className="muted">
              Read the provided input using <code>Scanner</code> + <code>nextLine()</code>, then print it.
            </p>
            <div className="row gap mt">
              <div className="chip info">Provided input: <strong>hello ocean</strong></div>
            </div>
          </div>
          <div className="chip">⭐ XP: {xp}</div>
        </div>
      </section>

      {/* Editor */}
      <section className="card">
        <div className="editor-wrap">
          <Editor
            height="260px"
            defaultLanguage="java"
            defaultValue={starter}
            value={code}
            onChange={(v) => setCode(v ?? "")}
            options={{
              fontSize: 14,
              minimap: { enabled: false },
              scrollBeyondLastLine: false,
              wordWrap: "on",
              tabSize: 2,
              lineNumbers: "on"
            }}
            theme="vs-light"
          />
        </div>

        <div className="row gap mt">
          <button className="btn primary" onClick={handleSend}>Run & Send Bottle 🌊</button>
          <button className="btn" onClick={handleReset}>Reset</button>
          <p className={`feedback ${feedback.startsWith("Perfect") || feedback.startsWith("Perfect") ? "ok" : "err"}`}>{feedback}</p>
        </div>
      </section>

      {/* Ocean */}
      <section className="ocean">
        <div className="sun" />
        <div className="cloud cloud-a" />
        <div className="cloud cloud-b" />

        <svg className="wave wave-1" viewBox="0 0 1200 100" preserveAspectRatio="none" aria-hidden="true">
          <path d="M0,40 Q150,70 300,40 T600,40 T900,40 T1200,40 V100 H0 Z"></path>
        </svg>
        <svg className="wave wave-2" viewBox="0 0 1200 100" preserveAspectRatio="none" aria-hidden="true">
          <path d="M0,48 Q150,78 300,48 T600,48 T900,48 T1200,48 V100 H0 Z"></path>
        </svg>
        <svg className="wave wave-3" viewBox="0 0 1200 100" preserveAspectRatio="none" aria-hidden="true">
          <path d="M0,56 Q150,86 300,56 T600,56 T900,56 T1200,56 V100 H0 Z"></path>
        </svg>

        {/* bottle */}
        <div className={`bottle-wrap ${sent ? "sailing" : "idle"}`}>
          {sent && <div className="speech">{consoleData.stdout || " "}</div>}
          <div className="bottle"><BottleSVG /></div>
        </div>
      </section>

      {/* Console Panel */}
      <section className="card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <h3 className="card-subtitle">Console</h3>
          <div style={{ display: "flex", gap: 8 }}>
            <button className={`btn ${activeConsoleTab === "output" ? "primary" : ""}`} onClick={() => setActiveConsoleTab("output")}>Output</button>
            <button className={`btn ${activeConsoleTab === "logs" ? "primary" : ""}`} onClick={() => setActiveConsoleTab("logs")}>Logs</button>
          </div>
        </div>

        {activeConsoleTab === "output" ? (
          <div className="console-grid">
            <div className="console-box">
              <div className="console-title">stdin</div>
              <pre className="console-area">{consoleData.stdin}</pre>
            </div>
            <div className="console-box">
              <div className="console-title">stdout</div>
              <pre className="console-area">{consoleData.stdout || ""}</pre>
            </div>
          </div>
        ) : (
          <div className="console-logs">
            <div className="console-title">Logs / Hints</div>
            <pre className="console-log-area">
{(consoleData.logs && consoleData.logs.length) ? consoleData.logs.join("\n") : "No logs yet. Run the code to see hints."}
            </pre>
          </div>
        )}
      </section>

      {/* Hints */}
      <section className="card">
        <h3 className="card-subtitle">Hints</h3>
        <ul className="list">
          <li>Create scanner: <code>Scanner sc = new Scanner(System.in);</code></li>
          <li>Read full line: <code>String msg = sc.nextLine();</code> (input has a space)</li>
          <li>Print it: <code>System.out.println(msg);</code></li>
          <li>If you do <code>System.out.println("Hello " + msg);</code> we will simulate it and show the full output.</li>
        </ul>
      </section>
    </div>
  );
}
