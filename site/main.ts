// Wires the page to the pure demo in demo.ts. All text goes in with
// textContent, never innerHTML, so whatever someone types stays text.
import { typescriptName, isJavaScript } from "../src/report.ts";
import {
  addFile,
  annotations,
  ignoreFile,
  removeIgnoreLine,
  unusedLines,
  initialRepo,
  parseName,
  removeFile,
  renameToTypeScript,
  run,
  type Repo,
} from "./demo.ts";

const state: { repo: Repo } = { repo: initialRepo };

const query = <T extends Element>(selector: string): T => {
  const element = document.querySelector<T>(selector);
  if (!element) throw new Error(`Missing ${selector}`);
  return element;
};

const node = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] => {
  const element = document.createElement(tag);
  element.className = className;
  element.append(...children);
  return element;
};

const button = (
  label: string,
  className: string,
  onClick: () => void,
  description = label,
): HTMLButtonElement => {
  const element = node("button", className, label);
  element.type = "button";
  element.setAttribute("aria-label", description);
  element.addEventListener("click", onClick);
  return element;
};

const fileName = (file: string): string =>
  file.slice(file.lastIndexOf("/") + 1);

const fileRow = (file: string, { ignored }: Repo): HTMLLIElement => {
  const isIgnored = ignored.includes(file);
  const failing = isJavaScript(file) && !isIgnored;
  const actions = node("div", "actions");
  if (failing) {
    const target = fileName(typescriptName(file));
    actions.append(
      button(
        `Rename to ${target}`,
        "fix",
        () => update(renameToTypeScript(state.repo, file)),
        `Rename ${file} to ${target}`,
      ),
      button(
        "Ignore",
        "",
        () => update(ignoreFile(state.repo, file)),
        `Add ${file} to .tsonlyignore`,
      ),
    );
  }
  actions.append(
    button(
      "Delete",
      "",
      () => update(removeFile(state.repo, file)),
      `Delete ${file}`,
    ),
  );
  const badge = isIgnored ? [node("span", "badge", "in .tsonlyignore")] : [];
  const className = `file${failing ? " js" : ""}${isIgnored ? " ignored" : ""}`;
  return node("li", className, node("code", "", file), ...badge, actions);
};

const renderFiles = (repo: Repo): void =>
  query("#files").replaceChildren(
    ...[...repo.files].sort().map((file) => fileRow(file, repo)),
  );

const renderTerminal = (repo: Repo): void => {
  const { ok, lines } = run(repo);
  query("#terminal").replaceChildren(
    node("span", "prompt", "$ npx ts-only"),
    ...lines.flatMap((line) => ["\n", node("span", ok ? "ok" : "bad", line)]),
  );
};

const renderPullRequest = (repo: Repo): void => {
  const failures = annotations(repo);
  const passing = failures.length === 0;
  const head = node(
    "div",
    `pr-head ${passing ? "pass" : "fail"}`,
    node("span", "", passing ? "✅" : "❌"),
    node("span", "", "ts-only"),
    node("span", "state", passing ? "Passing" : "Failing"),
  );
  const body = passing
    ? node("p", "pr-empty", "No JavaScript files found.")
    : node(
        "ul",
        "annotations",
        ...failures.map(({ title, file, message }) =>
          node("li", "", node("code", "", `${title} · ${file}`), message),
        ),
      );
  const gate = node(
    "div",
    `merge${passing ? " ready" : ""}`,
    passing ? "Ready to merge" : "Merging is blocked: ts-only has to pass",
  );
  query("#pr").replaceChildren(head, body, gate);
};

const renderIgnoreFile = (repo: Repo): void => {
  const unused = new Set(unusedLines(repo).map(({ pattern }) => pattern));
  query<HTMLElement>("#ignore-box").hidden = repo.ignored.length === 0;
  query("#ignore-lines").replaceChildren(
    ...repo.ignored.map((file) => {
      const pattern = `/${file}`;
      return node(
        "li",
        unused.has(pattern) ? "unused" : "",
        node("code", "", pattern),
        button(
          "Delete line",
          "",
          () => update(removeIgnoreLine(state.repo, file)),
          `Delete the line ${pattern} from .tsonlyignore`,
        ),
      );
    }),
  );
};

const render = (): void => {
  const { repo } = state;
  renderFiles(repo);
  renderTerminal(repo);
  renderPullRequest(repo);
  renderIgnoreFile(repo);
};

const update = (repo: Repo): void => {
  state.repo = repo;
  render();
};

/** Adds the file when it is a valid new path; returns what to tell the user otherwise. */
const tryAdd = (input: string): string => {
  const name = parseName(input);
  if (!name) return "Use a path like src/utils.js, with no spaces.";
  if (state.repo.files.includes(name)) {
    return `${name} is already in the repository.`;
  }
  update(addFile(state.repo, name));
  return "";
};

const setUpForm = (): void => {
  const input = query<HTMLInputElement>("#add-input");
  const error = query("#add-error");
  const add = (value: string): void => {
    error.textContent = tryAdd(value);
    if (!error.textContent) input.value = "";
  };
  query("#add-form").addEventListener("submit", (event) => {
    event.preventDefault();
    add(input.value);
  });
  document
    .querySelectorAll<HTMLButtonElement>(".chip")
    .forEach((chip) =>
      chip.addEventListener("click", () => add(chip.dataset.file ?? "")),
    );
  query("#reset").addEventListener("click", () => {
    error.textContent = "";
    update(initialRepo);
  });
  query("#run").addEventListener("click", () => renderTerminal(state.repo));
};

const ARROWS: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1 };

const setUpTabs = (): void => {
  const tabs = [
    ...document.querySelectorAll<HTMLButtonElement>('[role="tab"]'),
  ];
  const select = (selected: HTMLButtonElement): void =>
    tabs.forEach((tab) => {
      const on = tab === selected;
      tab.setAttribute("aria-selected", String(on));
      tab.tabIndex = on ? 0 : -1;
      query(`#${tab.getAttribute("aria-controls")}`).toggleAttribute(
        "hidden",
        !on,
      );
    });
  tabs.forEach((tab, index) => {
    tab.addEventListener("click", () => select(tab));
    tab.addEventListener("keydown", ({ key }) => {
      const step = ARROWS[key] ?? 0;
      if (!step) return;
      const next = tabs[(index + step + tabs.length) % tabs.length];
      select(next);
      next.focus();
    });
  });
};

// The "Works with" picker: one tile pressed at a time, showing its panel.
const setUpTools = (): void => {
  const tiles = [...document.querySelectorAll<HTMLButtonElement>(".tool")];
  tiles.forEach((tile) =>
    tile.addEventListener("click", () =>
      tiles.forEach((other) => {
        const on = other === tile;
        other.setAttribute("aria-pressed", String(on));
        query(`#${other.getAttribute("aria-controls")}`).toggleAttribute(
          "hidden",
          !on,
        );
      }),
    ),
  );
};

const setUpCopy = (): void =>
  document
    .querySelectorAll<HTMLButtonElement>("button[data-copy]")
    .forEach((copy) =>
      copy.addEventListener("click", () => {
        const text = query(`#${copy.dataset.copy}`).textContent ?? "";
        const say = (message: string): void => {
          copy.textContent = message;
          setTimeout(() => (copy.textContent = "Copy"), 1500);
        };
        navigator.clipboard.writeText(text).then(
          () => say("Copied"),
          () => say("Copy failed"),
        );
      }),
    );

render();
setUpForm();
setUpTabs();
setUpTools();
setUpCopy();
