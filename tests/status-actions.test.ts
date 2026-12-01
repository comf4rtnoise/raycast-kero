import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import { buildGroups } from "../src/lib/model";

// As in command-actions.test.ts, execute the command's TSX without the Raycast host.
// Keep the native components as named nodes; exercise their actual event callbacks.
const filename = join(__dirname, "../src/search-sessions.tsx");
const compiled = ts.transpileModule(readFileSync(filename, "utf8"), {
  fileName: filename,
  compilerOptions: {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.CommonJS,
    jsx: ts.JsxEmit.React,
    jsxFactory: "element",
  },
}).outputText;

interface View {
  name: string;
  children: View[];
  title: string;
  id: string;
  value: string;
  tooltip: string;
  shortcut: { modifiers: string[]; key: string };
  actions: View;
  key?: string;
  searchText?: string;
  searchBarAccessory: View;
  onAction(): void;
  onChange(value: string): void;
  onSearchTextChange(value: string): void;
}

const host = (name: string) => (props: Partial<View>) => ({ ...props, name });
const Action = Object.assign(host("Action"), { Push: host("Push"), CopyToClipboard: host("Copy") });
const List = Object.assign(host("List"), {
  Section: host("Section"),
  Item: host("Item"),
  EmptyView: host("EmptyView"),
  Dropdown: Object.assign(host("Dropdown"), { Item: host("Option"), Section: host("Group") }),
});

function command(statuses: string[], error?: Error) {
  const groups = buildGroups([{ id: "session", panes: statuses.map((status) => ({ id: status, status })) }], []);
  let cursor = 0;
  const state: string[] = [];
  const modules: Record<string, unknown> = {
    react: {
      useState(initial: string) {
        const slot = cursor++;
        state[slot] ??= initial;
        return [
          state[slot],
          (next: string | ((current: string) => string)) => {
            state[slot] = typeof next === "function" ? next(state[slot]) : next;
          },
        ];
      },
      useRef: (current: unknown) => ({ current }),
      useEffect: () => {},
    },
    "@raycast/api": {
      Action,
      ActionPanel: Object.assign(host("Panel"), { Section: host("Section") }),
      List,
      Icon: {},
      Color: {},
      Keyboard: { Shortcut: { Common: {} } },
      getPreferenceValues: () => ({}),
    },
    "@raycast/utils": {},
    "./new-session": { NewSessionForm: host("Form") },
    "./components/install-kero-action": { InstallKeroAction: () => null },
    "./hooks/use-sessions": { useSessions: () => ({ groups, error, hasSnapshot: true }) },
  };
  const exports = {} as { default(): View };
  const requireFromCommand = createRequire(filename);
  runInNewContext(
    compiled,
    {
      exports,
      require: (id: string) => modules[id] ?? requireFromCommand(id),
      element: (component: (props: object) => unknown, props: object | null, ...children: unknown[]) =>
        component({ ...props, children: children.flat(Infinity).filter(Boolean) }),
    },
    { filename },
  );
  return () => {
    cursor = 0;
    return exports.default();
  };
}

function descendants(view: View): View[] {
  return view.children.flatMap((child) => [child, ...descendants(child)]);
}
const rows = (list: View) => descendants(list).filter((node) => node.name === "Item");

function toggle(view: View, title: "Show All Statuses" | "Show Needs Attention") {
  const action = descendants(view.actions).find((node) => node.name === "Action" && node.title === title);
  assert.ok(action, `Missing ${title} on ${view.title}`);
  assert.deepEqual([...action.shortcut.modifiers], ["cmd", "shift"]);
  assert.equal(action.shortcut.key, "f");
  action.onAction();
}

const concrete = ["Working", "Waiting", "Error", "Idle", "Exited"];
const statuses = concrete.map((title) => title.toLowerCase());

test("native status dropdown and pane action share one selection without replacing the primary action", () => {
  const render = command([...statuses, "unknown"]);
  const dropdown = render().searchBarAccessory;
  assert.equal(dropdown.name, "Dropdown");
  assert.equal(dropdown.tooltip, "Filter by Pane Status");
  assert.equal(dropdown.value, "all");
  assert.deepEqual(
    descendants(dropdown)
      .filter((n) => n.name === "Option")
      .map((n) => [n.title, n.value]),
    [
      ["All Statuses", "all"],
      ["Needs Attention", "attention"],
      ...concrete.map((title) => [title, title.toLowerCase()]),
    ],
  );
  const group = dropdown.children.find((node) => node.name === "Group" && node.children[0]?.value === "working");
  assert.ok(group);
  assert.deepEqual(
    group.children.map((option) => option.title),
    concrete,
  );

  for (const selection of ["all", ...statuses]) {
    dropdown.onChange(selection);
    const list = render();
    const panes = rows(list);
    assert.equal(list.searchBarAccessory.value, selection);
    assert.deepEqual(
      panes.map((p) => p.id),
      selection === "all" ? [...statuses, "unknown"] : [selection],
    );
    assert.equal(panes[0].actions.children[0].title, "Open in Kero");
    toggle(panes[0], "Show Needs Attention");
    const attention = render();
    assert.equal(attention.searchBarAccessory.value, "attention");
    assert.deepEqual(
      rows(attention).map((p) => p.id),
      ["waiting", "error"],
    );
    toggle(rows(attention)[0], "Show All Statuses");
    assert.equal(render().searchBarAccessory.value, "all");
  }
});

test("the empty view can restore all statuses without clearing an active search", () => {
  const render = command(["working"], new Error("Disconnected"));
  const query = "working";
  render().onSearchTextChange(query);
  const initial = render();
  toggle(rows(initial)[0], "Show Needs Attention");
  const empty = render();
  assert.equal(empty.searchBarAccessory.value, "attention");
  // The connection warning would reappear if the active query were cleared.
  assert.deepEqual(rows(empty), []);
  const emptyView = empty.children.find((node) => node.name === "EmptyView");
  assert.ok(emptyView);
  toggle(emptyView, "Show All Statuses");
  const restored = render();
  assert.equal(restored.searchBarAccessory.value, "all");
  assert.deepEqual(
    rows(restored).map((p) => p.id),
    ["working"],
  );
  // Raycast owns uncontrolled search text. Neither remount the list nor override its value.
  for (const list of [empty, restored]) {
    assert.equal(list.key, initial.key);
    assert.equal(list.searchText ?? query, query);
  }
  restored.onSearchTextChange("");
  assert.deepEqual(
    rows(render()).map((p) => p.id),
    ["working", "connection-warning"],
  );
});

test("a no-match status selection can switch to attention from the empty view", () => {
  const render = command(["waiting"]);
  render().searchBarAccessory.onChange("error");
  const list = render();
  assert.deepEqual(rows(list), []);
  const empty = list.children.find((node) => node.name === "EmptyView");
  assert.ok(empty);
  assert.equal(empty.title, "No Matching Panes");
  toggle(empty, "Show Needs Attention");
  const attention = render();
  assert.equal(attention.searchBarAccessory.value, "attention");
  assert.deepEqual(
    rows(attention).map((p) => p.id),
    ["waiting"],
  );
});

test("the connection warning can toggle the filter even when no pane matches", () => {
  const render = command(["idle"], new Error("Disconnected"));
  const warning = rows(render()).find((p) => p.id === "connection-warning");
  assert.ok(warning);
  toggle(warning, "Show Needs Attention");
  const attention = render();
  assert.equal(attention.searchBarAccessory.value, "attention");
  assert.deepEqual(
    rows(attention).map((p) => p.id),
    ["connection-warning"],
  );
  toggle(rows(attention)[0], "Show All Statuses");
  assert.equal(render().searchBarAccessory.value, "all");
});
