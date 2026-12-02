#!/usr/bin/env node
/**
 * GuardRail CI — Deterministic Markdown & OpenAPI Golden Regression Suite Synthesizer
 * Zero dependencies. Runs in GitHub Actions in < 3 seconds.
 *
 * Usage:
 *   node cli/guardrail-ci.mjs --docs ./docs --out ./guardrail-golden.json [--strict]
 */
import fs from 'node:fs';
import path from 'node:path';

function parseArgs(argv) {
  const args = { docs: '.', out: 'guardrail-golden.json', strict: false, maxCases: 50 };
  for (let i = 2; i < argv.length; i++) {
    if (argv[i] === '--docs' && argv[i + 1]) args.docs = argv[++i];
    else if (argv[i] === '--out' && argv[i + 1]) args.out = argv[++i];
    else if (argv[i] === '--max' && argv[i + 1]) args.maxCases = Math.max(5, Number(argv[++i]) || 50);
    else if (argv[i] === '--strict') args.strict = true;
  }
  return args;
}

function walkDocs(dir, files = []) {
  if (!fs.existsSync(dir)) return files;
  const stat = fs.statSync(dir);
  if (stat.isFile()) {
    files.push(dir);
    return files;
  }
  const skip = new Set(['node_modules', '.git', 'dist', '.next', 'build']);
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (skip.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkDocs(full, files);
    else if (/\.(md|mdx|yaml|yml|json)$/i.test(entry.name)) files.push(full);
  }
  return files;
}

function analyzeMarkdown(filePath, relPath) {
  const raw = fs.readFileSync(filePath, 'utf8');
  const lines = raw.split(/\r?\n/);
  const assertions = [];
  const findings = [];
  let currentHeading = path.basename(filePath);

  for (let idx = 0; idx < lines.length; idx++) {
    const line = lines[idx];
    const hMatch = /^(#{1,3})\s+(.+)$/.exec(line.trim());
    if (hMatch) {
      currentHeading = hMatch[2].replace(/[`*#]/g, '').trim();
    }

    // Detect deprecated / v1 / legacy warnings in docs (high RAG hallucination risk!)
    if (/\b(deprecated|legacy|removed in v|do not use|breaking change)\b/i.test(line)) {
      findings.push({
        severity: 'HIGH',
        type: 'DEPRECATED_REFERENCE_DRIFT_RISK',
        file: relPath,
        line: idx + 1,
        excerpt: line.trim().slice(0, 140),
      });
      assertions.push({
        id: `GR-DEP-${assertions.length + 1}`,
        sourceFile: relPath,
        section: currentHeading,
        question: `What is the current recommended behavior for "${currentHeading}" and what deprecated usage must be avoided?`,
        mustCite: relPath,
        mustNotHallucinate: 'deprecated or removed parameters without warning',
        expectedEvidence: line.trim().slice(0, 180),
      });
    }

    // Extract CLI flags or API endpoints as deterministic citation assertions
    const endpointMatch = /\b(GET|POST|PUT|PATCH|DELETE)\s+(\/[a-zA-Z0-9_\-/{}:.]+)/.exec(line);
    if (endpointMatch) {
      assertions.push({
        id: `GR-API-${assertions.length + 1}`,
        sourceFile: relPath,
        section: currentHeading,
        question: `What HTTP method and path does "${currentHeading}" require?`,
        mustCite: relPath,
        requiredTokens: [endpointMatch[1], endpointMatch[2]],
        expectedEvidence: line.trim().slice(0, 180),
      });
    }

    // Detect broken relative markdown links
    const linkRe = /\[([^\]]+)\]\((?!https?:|mailto:|#)([^)]+)\)/g;
    let m;
    while ((m = linkRe.exec(line)) !== null) {
      const targetRel = m[2].split('#')[0].split('?')[0];
      if (!targetRel) continue;
      const resolved = path.resolve(path.dirname(filePath), targetRel);
      if (!fs.existsSync(resolved)) {
        findings.push({
          severity: 'MEDIUM',
          type: 'BROKEN_CITATION_LINK',
          file: relPath,
          line: idx + 1,
          excerpt: `Broken link target: ${targetRel}`,
        });
      }
    }
  }

  return { assertions, findings };
}

function main() {
  const args = parseArgs(process.argv);
  const rootDir = path.resolve(args.docs);
  const files = walkDocs(rootDir);

  const allAssertions = [];
  const allFindings = [];

  for (const f of files) {
    if (/\.(md|mdx)$/i.test(f)) {
      const rel = path.relative(rootDir, f).replace(/\\/g, '/') || path.basename(f);
      const { assertions, findings } = analyzeMarkdown(f, rel);
      allAssertions.push(...assertions);
      allFindings.push(...findings);
    }
  }

  const trimmedAssertions = allAssertions.slice(0, args.maxCases);
  const highRiskCount = allFindings.filter((f) => f.severity === 'HIGH').length;
  const mediumRiskCount = allFindings.filter((f) => f.severity === 'MEDIUM').length;

  const report = {
    tool: 'GuardRail CI',
    version: '1.0.0',
    generatedAt: new Date().toISOString(),
    scannedDir: rootDir,
    filesScanned: files.length,
    assertionsSynthesized: trimmedAssertions.length,
    summary: {
      highRiskDriftFindings: highRiskCount,
      brokenCitationLinks: mediumRiskCount,
      status: args.strict && (highRiskCount > 0 || mediumRiskCount > 0) ? 'FAIL' : 'PASS',
    },
    findings: allFindings.slice(0, 30),
    goldenSuite: trimmedAssertions,
  };

  fs.writeFileSync(path.resolve(args.out), JSON.stringify(report, null, 2), 'utf8');
  console.log(
    `[GuardRail CI] Scanned ${files.length} files -> Synthesized ${trimmedAssertions.length} golden assertions | High-risk drift: ${highRiskCount} | Broken links: ${mediumRiskCount} | Output: ${args.out}`,
  );

  if (args.strict && report.summary.status === 'FAIL') {
    process.exit(1);
  }
}

main();
