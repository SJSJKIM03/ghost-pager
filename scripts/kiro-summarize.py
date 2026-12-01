#!/usr/bin/env python3
"""Summarize a `kiro-cli chat --output-format stream-json` run into a Markdown record.

Reads the ACP JSON Lines stream written by scripts/kiro-run.sh and extracts the session id,
tool calls, the final answer and the metered credits. Paths under the home directory are
shortened so the record can be committed. Standard library only.
"""
import argparse
import datetime as dt
import json
import os
import re

KST = dt.timezone(dt.timedelta(hours=9))


def sanitize(text: str, repo: str) -> str:
    home = os.path.expanduser("~")
    text = text.replace(repo, "<repo>")
    text = text.replace(home, "~")
    # never let anything that looks like a bearer token or key slip into the record
    text = re.sub(r"(?i)(token|secret|password|api[_-]?key)(\"?\s*[:=]\s*\"?)[A-Za-z0-9._\-]{16,}",
                  r"\1\2<redacted>", text)
    return text


def short(value, limit=160):
    s = value if isinstance(value, str) else json.dumps(value, ensure_ascii=False)
    s = " ".join(s.split())
    return s if len(s) <= limit else s[: limit - 1] + "…"


def main() -> None:
    ap = argparse.ArgumentParser()
    for name in ("raw", "prompt", "stderr", "rc", "start", "end", "num", "slug", "args", "repo", "out", "ledger"):
        ap.add_argument("--" + name, required=True)
    a = ap.parse_args()

    session = None
    credits = 0.0
    final_text = ""
    status = "unknown"
    tools = {}          # toolCallId -> dict
    order = []
    errors = []
    model = None
    mode = None
    agent_text_chunks = []

    with open(a.raw, encoding="utf-8", errors="replace") as fh:
        for line in fh:
            line = line.strip()
            if not line:
                continue
            try:
                ev = json.loads(line)
            except json.JSONDecodeError:
                continue
            etype = ev.get("type")
            data = ev.get("data") or {}
            session = session or data.get("sessionId")
            if etype == "metadata":
                for m in data.get("meteringUsage") or []:
                    if m.get("unit") == "credit":
                        credits += float(m.get("value") or 0)
            elif etype == "runFinished":
                status = data.get("status", status)
                final_text = data.get("finalText") or final_text
            elif etype == "runError":
                status = "error"
                errors.append(short(data.get("message", ""), 400))
            elif etype == "sessionUpdate":
                up = data.get("update") or {}
                kind = up.get("sessionUpdate")
                if kind in ("tool_call", "tool_call_update"):
                    tid = up.get("toolCallId") or str(len(order))
                    if tid not in tools:
                        tools[tid] = {"title": "", "kind": "", "status": "", "input": None, "locations": []}
                        order.append(tid)
                    t = tools[tid]
                    t["title"] = up.get("title") or t["title"]
                    t["kind"] = up.get("kind") or t["kind"]
                    t["status"] = up.get("status") or t["status"]
                    if up.get("rawInput") is not None:
                        t["input"] = up.get("rawInput")
                    for loc in up.get("locations") or []:
                        p = loc.get("path")
                        if p and p not in t["locations"]:
                            t["locations"].append(p)
                elif kind == "agent_message_chunk":
                    c = up.get("content") or {}
                    if c.get("type") == "text":
                        agent_text_chunks.append(c.get("text", ""))
                elif kind == "config_option_update":
                    for opt in up.get("configOptions") or []:
                        if opt.get("id") == "model":
                            model = opt.get("currentValue") or model
                        if opt.get("id") == "mode":
                            mode = opt.get("currentValue") or mode

    if not final_text:
        final_text = "".join(agent_text_chunks)

    start = dt.datetime.fromtimestamp(int(a.start), KST)
    end = dt.datetime.fromtimestamp(int(a.end), KST)
    dur = int(a.end) - int(a.start)
    prompt = open(a.prompt, encoding="utf-8").read()
    stderr_tail = ""
    if os.path.exists(a.stderr):
        lines = [l for l in open(a.stderr, encoding="utf-8", errors="replace").read().splitlines() if l.strip()]
        stderr_tail = "\n".join(lines[-15:])

    out = []
    out.append(f"# Kiro run {a.num} — {a.slug}\n")
    out.append(f"- **When (KST):** {start:%Y-%m-%d %H:%M:%S} → {end:%H:%M:%S} ({dur // 60}m {dur % 60}s)")
    out.append(f"- **Command:** `kiro-cli chat --v3 --no-interactive --output-format stream-json {a.args}` (prompt on stdin)")
    out.append(f"- **Session:** `{session}`")
    if model:
        out.append(f"- **Model (reported):** `{model}`")
    if mode:
        out.append(f"- **Mode (reported):** `{mode}`")
    out.append(f"- **Metered credits:** {credits:.3f}")
    out.append(f"- **Exit code / status:** {a.rc} / {status}")
    if errors:
        out.append(f"- **Errors:** {'; '.join(errors)}")
    out.append("\n## Prompt\n")
    out.append("```text\n" + sanitize(prompt.strip(), a.repo) + "\n```")
    out.append(f"\n## Tool calls ({len(order)})\n")
    if order:
        out.append("| # | tool | kind | target | status |")
        out.append("|---|------|------|--------|--------|")
        for i, tid in enumerate(order, 1):
            t = tools[tid]
            target = ", ".join(t["locations"]) if t["locations"] else (short(t["input"], 120) if t["input"] is not None else "")
            cell = sanitize(target, a.repo).replace("|", "\\|")
            title = sanitize(short(t["title"], 80), a.repo).replace("|", "\\|")
            out.append(f"| {i} | {title} | {t['kind']} | {cell} | {t['status']} |")
    out.append("\n## Final response from Kiro\n")
    out.append(sanitize(final_text.strip() or "(empty)", a.repo))
    if stderr_tail:
        out.append("\n## stderr (tail)\n")
        out.append("```text\n" + sanitize(stderr_tail, a.repo) + "\n```")
    out.append("")
    with open(a.out, "w", encoding="utf-8") as fh:
        fh.write("\n".join(out))

    new_ledger = not os.path.exists(a.ledger)
    with open(a.ledger, "a", encoding="utf-8") as fh:
        if new_ledger:
            fh.write("start_kst\tnum\tslug\targs\tcredits\tstatus\tduration_s\n")
        fh.write(f"{start:%Y-%m-%d %H:%M:%S}\t{a.num}\t{a.slug}\t{a.args}\t{credits:.4f}\t{status}\t{dur}\n")
    print(f"credits={credits:.4f} status={status} tools={len(order)}")


if __name__ == "__main__":
    main()
