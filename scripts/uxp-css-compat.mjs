import { formatRgb, parse } from "culori";
import postcss from "postcss";

const UXP_FALLBACKS = `
html, body, #app {
  height: 100%;
}
[data-slot="alert"],
[data-slot="card-header"] {
  display: flex;
  flex-direction: column;
}
[data-slot="card"] > * + *,
[data-slot="empty"] > * + *,
[data-slot="empty-header"] > * + *,
[data-slot="card-content"] > * + *,
.flex.flex-col > * + * {
  margin-top: 8px;
}
.flex:not(.flex-col) > * + * {
  margin-left: 8px;
}
`;

const convertColorFunctions = function convertColorFunctions(value) {
  return value.replaceAll(
    /(?<colorFn>oklch|oklab)\((?:[^()]|\([^()]*\))*\)/giu,
    (match) => {
      const parsed = parse(match);
      return parsed ? formatRgb(parsed) : match;
    }
  );
};

const firstColorMixArg = function firstColorMixArg(value) {
  return value.replaceAll(/color-mix\((?:[^()]|\([^()]*\))*\)/giu, (match) => {
    const inner = match.slice(match.indexOf("(") + 1, -1);
    const parts = [];
    let current = "";
    let depth = 0;
    for (const char of inner) {
      if (char === "(") {
        depth += 1;
      }
      if (char === ")") {
        depth -= 1;
      }
      if (char === "," && depth === 0) {
        parts.push(current.trim());
        current = "";
        continue;
      }
      current += char;
    }
    if (current.trim()) {
      parts.push(current.trim());
    }
    const colors = parts
      .slice(1)
      .map((part) => part.replace(/\s+[\d.]+%$/u, "").trim());
    const usable = colors.find((color) => color && color !== "transparent");
    return usable || match;
  });
};

const unwrapPseudo = function unwrapPseudo(selector, name) {
  const token = `:${name}(`;
  let result = selector;
  let index = result.indexOf(token);
  while (index !== -1) {
    let depth = 0;
    let end = -1;
    for (let i = index + token.length - 1; i < result.length; i += 1) {
      if (result[i] === "(") {
        depth += 1;
      }
      if (result[i] === ")") {
        depth -= 1;
        if (depth === 0) {
          end = i;
          break;
        }
      }
    }
    if (end === -1) {
      break;
    }
    const inner = result.slice(index + token.length, end);
    result = `${result.slice(0, index)}${inner}${result.slice(end + 1)}`;
    index = result.indexOf(token);
  }
  return result;
};

const rewriteSelector = function rewriteSelector(selector) {
  let next = selector;
  if (next.includes(":is(.dark *)")) {
    next = next.replaceAll(":is(.dark *)", "");
    if (!next.startsWith(".dark")) {
      next = `.dark ${next}`;
    }
  }
  return unwrapPseudo(unwrapPseudo(next, "where"), "is")
    .replaceAll(/:host\b/gu, ":root")
    .replaceAll("::backdrop", "")
    .replaceAll(/\s+,/gu, ",")
    .trim();
};

const flattenUnsupportedAtRules = function flattenUnsupportedAtRules() {
  return {
    postcssPlugin: "uxp-flatten-at-rules",
    Once(root) {
      const flattenOnce = () => {
        let changed = false;
        root.walkAtRules((rule) => {
          if (rule.name === "layer" || rule.name === "supports") {
            changed = true;
            if (rule.nodes) {
              rule.replaceWith(rule.nodes);
            } else {
              rule.remove();
            }
            return;
          }
          if (rule.name === "property") {
            changed = true;
            rule.remove();
          }
        });
        return changed;
      };

      while (flattenOnce()) {
        // Keep flattening until nested at-rules are gone.
      }
    },
  };
};

const rewriteSelectors = function rewriteSelectors() {
  return {
    postcssPlugin: "uxp-rewrite-selectors",
    Rule(rule) {
      const next = rule.selectors.map(rewriteSelector).filter(Boolean);
      if (next.length) {
        rule.selectors = next;
      }
    },
  };
};

const rewriteValues = function rewriteValues() {
  return {
    postcssPlugin: "uxp-rewrite-values",
    Declaration(decl) {
      let value = convertColorFunctions(decl.value);
      value = firstColorMixArg(value);
      if (decl.prop === "font" && value === "inherit") {
        decl.prop = "font-family";
        decl.value = "inherit";
        return;
      }
      decl.value = value;
    },
  };
};

export const transformCssForUxp = async function transformCssForUxp(css) {
  const result = await postcss([
    flattenUnsupportedAtRules(),
    rewriteSelectors(),
    rewriteValues(),
  ]).process(css, { from: undefined });

  return `${result.css}\n${UXP_FALLBACKS}`;
};

export const uxpCssCompat = function uxpCssCompat() {
  return {
    name: "uxp-css-compat",
    enforce: "post",
    async generateBundle(_, bundle) {
      await Promise.all(
        Object.values(bundle).map(async (item) => {
          if (item.type === "asset" && item.fileName.endsWith(".css")) {
            item.source = await transformCssForUxp(String(item.source));
          }
          if (item.type === "asset" && item.fileName.endsWith(".html")) {
            item.source = String(item.source).replaceAll(
              /\s+crossorigin(?:="[^"]*")?/gu,
              ""
            );
          }
        })
      );
    },
  };
};
