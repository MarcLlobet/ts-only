import { search, type Entry } from "./docs-search.ts";

// The small amount of script the documentation needs: copy buttons, the package
// manager choice shared by every tab group, the table of contents highlight and search.

const query = <T extends Element>(selector: string): T => {
  const element = document.querySelector<T>(selector);
  if (!element) throw new Error(`Missing ${selector}`);
  return element;
};

const all = <T extends Element>(selector: string): T[] => [
  ...document.querySelectorAll<T>(selector),
];

/** localStorage can throw (private windows, blocked storage), so it is optional. */
const remembered = {
  get: (): string | null => {
    try {
      return localStorage.getItem("ts-only:tab");
    } catch {
      return null;
    }
  },
  set: (label: string): void => {
    try {
      localStorage.setItem("ts-only:tab", label);
    } catch {
      // Not remembering the choice is fine.
    }
  },
};

const selectLabel = (label: string): void =>
  all<HTMLLabelElement>(".tab-label")
    .filter((tab) => tab.dataset.label === label)
    .forEach((tab) => {
      const input = tab.previousElementSibling;
      if (input instanceof HTMLInputElement) input.checked = true;
    });

const setUpTabs = (): void => {
  const saved = remembered.get();
  if (saved) selectLabel(saved);
  all<HTMLLabelElement>(".tab-label").forEach((tab) =>
    tab.addEventListener("click", () => {
      const label = tab.dataset.label ?? "";
      remembered.set(label);
      selectLabel(label);
    }),
  );
};

const setUpCopy = (): void =>
  all<HTMLButtonElement>("[data-copy-code]").forEach((button) =>
    button.addEventListener("click", () => {
      const code =
        button.parentElement?.querySelector("pre")?.textContent ?? "";
      const say = (message: string): void => {
        button.textContent = message;
        setTimeout(() => (button.textContent = "Copy"), 1500);
      };
      navigator.clipboard.writeText(code).then(
        () => say("Copied"),
        () => say("Copy failed"),
      );
    }),
  );

const setUpToc = (): void => {
  const links = all<HTMLAnchorElement>(".toc a");
  const headings = links
    .map((link) => document.getElementById(link.hash.slice(1)))
    .filter((heading): heading is HTMLElement => heading !== null);
  const observer = new IntersectionObserver(
    (entries) =>
      entries
        .filter(({ isIntersecting }) => isIntersecting)
        .forEach(({ target }) =>
          links.forEach((link) =>
            link.classList.toggle("active", link.hash === `#${target.id}`),
          ),
        ),
    { rootMargin: "-10% 0px -80% 0px" },
  );
  headings.forEach((heading) => observer.observe(heading));
};

const resultItem = (entry: Entry, root: string): HTMLLIElement => {
  const item = document.createElement("li");
  const link = document.createElement("a");
  const small = document.createElement("small");
  link.href = `${root}${entry.url.slice(1)}`;
  link.textContent = entry.heading;
  small.textContent = entry.title;
  link.append(small);
  item.append(link);
  return item;
};

const setUpSearch = (): void => {
  const dialog = query<HTMLDialogElement>("#search");
  const input = query<HTMLInputElement>("#search-input");
  const results = query("#search-results");
  const root = document.documentElement.dataset.root ?? "./";
  const state: { index: Promise<Entry[]> | undefined } = { index: undefined };

  const load = (): Promise<Entry[]> => {
    state.index ??= fetch(`${root}search-index.json`).then(
      (response) => response.json() as Promise<Entry[]>,
    );
    return state.index;
  };

  const show = async (): Promise<void> => {
    const found = search(await load(), input.value);
    results.replaceChildren(
      ...(found.length || !input.value
        ? found.map((entry) => resultItem(entry, root))
        : [
            Object.assign(document.createElement("li"), {
              className: "empty",
              textContent: "No results",
            }),
          ]),
    );
  };

  const open = (): void => {
    if (!dialog.open) dialog.showModal();
    input.select();
    void load();
  };

  query("#search-open").addEventListener("click", open);
  input.addEventListener("input", () => void show());
  document.addEventListener("keydown", (event) => {
    const typing = /^(input|textarea|select)$/i.test(
      (event.target as HTMLElement).tagName,
    );
    const shortcut = event.key === "/" && !typing;
    if (
      shortcut ||
      (event.key.toLowerCase() === "k" && (event.metaKey || event.ctrlKey))
    ) {
      event.preventDefault();
      open();
    }
  });
};

setUpTabs();
setUpCopy();
setUpToc();
setUpSearch();
