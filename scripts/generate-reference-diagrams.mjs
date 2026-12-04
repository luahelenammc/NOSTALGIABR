import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const registerPath = path.join(root, "src/data/reference-diagrams.json");
const entriesPath = path.join(root, "src/content/entries");
const assetsDir = path.join(root, "src/assets/media");
const palette = ["#176cb4", "#a65c3e", "#766eaa", "#637d36"];

function escapeXml(value) {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&apos;");
}

function wrap(value, max) {
  return value.split("\n").flatMap((segment) => {
    const words = segment.split(/\s+/).filter(Boolean);
    const lines = [];
    let line = "";
    for (const word of words) {
      if (line && `${line} ${word}`.length > max) {
        lines.push(line);
        line = word;
      } else line = line ? `${line} ${word}` : word;
    }
    if (line) lines.push(line);
    return lines;
  });
}

function textLines(lines, x, y, size, color, weight = 500, lineHeight = 18) {
  return `<text x="${x}" y="${y}" fill="${color}" font-family="system-ui, sans-serif" font-size="${size}" font-weight="${weight}">${lines.map((line, index) => `<tspan x="${x}" dy="${index ? lineHeight : 0}">${escapeXml(line)}</tspan>`).join("")}</text>`;
}

function placements(asset) {
  const count = asset.nodes.length;
  const width = 210;
  const height = 112;
  if (asset.kind === "cycle4") {
    return [
      { x: 44, y: 103, w: 275, h: 104 }, { x: 601, y: 103, w: 275, h: 104 },
      { x: 601, y: 235, w: 275, h: 104 }, { x: 44, y: 235, w: 275, h: 104 },
    ];
  }
  if (asset.kind === "cycle3") {
    return [
      { x: 47, y: 160, w: 250, h: 108 }, { x: 335, y: 160, w: 250, h: 108 }, { x: 623, y: 160, w: 250, h: 108 },
    ];
  }
  if (asset.kind === "compare2") {
    return [{ x: 48, y: 142, w: 382, h: 144 }, { x: 490, y: 142, w: 382, h: 144 }];
  }
  if (asset.kind.startsWith("branch") || asset.kind.startsWith("hub")) {
    const leaves = count - 1;
    const rootWidth = 250;
    const root = { x: 335, y: 101, w: rootWidth, h: 100 };
    if (leaves === 2) return [root, { x: 85, y: 238, w: 285, h: 100 }, { x: 550, y: 238, w: 285, h: 100 }];
    return [root, { x: 24, y: 238, w: 270, h: 100 }, { x: 325, y: 238, w: 270, h: 100 }, { x: 626, y: 238, w: 270, h: 100 }];
  }
  if (asset.kind === "rail6") {
    return Array.from({ length: count }, (_, index) => ({ x: 15 + index * 150, y: 161, w: 140, h: 114 }));
  }
  if (asset.kind === "rail4" || asset.kind === "row4") {
    return Array.from({ length: count }, (_, index) => ({ x: 26 + index * 222, y: 151, w: 192, h: 116 }));
  }
  if (asset.kind === "row3") {
    return Array.from({ length: count }, (_, index) => ({ x: 48 + index * 288, y: 153, w: 248, h: 112 }));
  }
  return Array.from({ length: count }, (_, index) => ({ x: 45 + index * (830 / count), y: 150, w: width, h: height }));
}

function nodeMarkup(node, box, index) {
  const [label, detail] = node;
  const accent = palette[index % palette.length];
  const compact = box.w <= 140;
  const labelLines = wrap(label, Math.max(12, Math.floor((box.w - (compact ? 35 : 34)) / (compact ? 8 : 9))));
  const detailLines = wrap(detail, Math.max(17, Math.floor((box.w - (compact ? 28 : 34)) / (compact ? 5.8 : 7.5)))).slice(0, 3);
  const labelY = box.y + 29;
  const detailY = labelY + labelLines.length * (compact ? 16 : 19) + 7;
  return `<g><rect x="${box.x}" y="${box.y}" width="${box.w}" height="${box.h}" rx="12" fill="#ffffff" stroke="#90b5d8" stroke-width="1.5"/><rect x="${box.x}" y="${box.y}" width="7" height="${box.h}" rx="3.5" fill="${accent}"/><circle cx="${box.x + 22}" cy="${box.y + 23}" r="4" fill="${accent}"/>${textLines(labelLines, box.x + (compact ? 30 : 36), labelY, compact ? 12 : 16, "#20364f", 750, compact ? 15 : 18)}${textLines(detailLines, box.x + (compact ? 15 : 18), detailY, compact ? 11 : 13, "#4d6680", 500, compact ? 13 : 16)}</g>`;
}

function edgeMarkup(asset, boxes) {
  const cycle = asset.kind.startsWith("cycle");
  if (asset.kind === "cycle4") {
    const [a,b,c,d] = boxes;
    return [
      `<path d="M ${a.x + a.w} ${a.y + a.h/2} C 430 135, 490 135, ${b.x} ${b.y + b.h/2}"/>`,
      `<path d="M ${b.x + b.w/2} ${b.y + b.h} L ${c.x + c.w/2} ${c.y}"/>`,
      `<path d="M ${c.x} ${c.y + c.h/2} C 490 287, 430 287, ${d.x + d.w} ${d.y + d.h/2}"/>`,
      `<path d="M ${d.x + d.w/2} ${d.y} L ${a.x + a.w/2} ${a.y + a.h}"/>`,
    ].join("");
  }
  if (asset.kind === "cycle3") {
    const [a,b,c] = boxes;
    return `<path d="M ${a.x + a.w} ${a.y + a.h/2} L ${b.x} ${b.y + b.h/2}"/><path d="M ${b.x + b.w} ${b.y + b.h/2} L ${c.x} ${c.y + c.h/2}"/><path d="M ${c.x + c.w/2} ${c.y + c.h} C 760 324, 160 324, ${a.x + a.w/2} ${a.y + a.h}"/>`;
  }
  return asset.edges.map(([from, to, label]) => {
    const a = boxes[from];
    const b = boxes[to];
    const ax = a.x + a.w / 2;
    const ay = a.y + a.h / 2;
    const bx = b.x + b.w / 2;
    const by = b.y + b.h / 2;
    const dx = bx - ax;
    const dy = by - ay;
    const scaleA = Math.min((a.w / 2) / Math.max(1, Math.abs(dx)), (a.h / 2) / Math.max(1, Math.abs(dy)));
    const scaleB = Math.min((b.w / 2) / Math.max(1, Math.abs(dx)), (b.h / 2) / Math.max(1, Math.abs(dy)));
    const x1 = ax + dx * scaleA;
    const y1 = ay + dy * scaleA;
    const x2 = bx - dx * scaleB;
    const y2 = by - dy * scaleB;
    return `<path d="M ${x1} ${y1} L ${x2} ${y2}"/>`;
  }).join("");
}

function svgFor(asset) {
  const id = asset.slug;
  const boxes = placements(asset);
  const title = escapeXml(asset.title);
  const desc = escapeXml(asset.alt);
  const titleLines = wrap(asset.title, 58);
  const header = textLines(titleLines, 32, 40, 24, "#20364f", 760, 26);
  const lowerHeader = asset.center && asset.kind === "cycle3" ? textLines(wrap(asset.center, 46), 460, 83, 13, "#4d6680", 600, 16).replaceAll("x=\"460\"", "text-anchor=\"middle\" x=\"460\"") : "";
  const nodes = asset.nodes.map((node, index) => nodeMarkup(node, boxes[index], index)).join("");
  const edges = edgeMarkup(asset, boxes);
  const cycleCenter = asset.kind === "cycle4" && asset.center
    ? textLines(wrap(asset.center, 20), 460, 176, 13, "#20364f", 650, 17).replaceAll("x=\"460\"", "text-anchor=\"middle\" x=\"460\"")
    : "";
  const rail = asset.kind.startsWith("rail") ? `<line x1="35" y1="222" x2="885" y2="222" stroke="#90b5d8" stroke-width="3"/>` : "";
  const edgeLayer = `<g fill="none" stroke="#176cb4" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" marker-end="url(#arrow)">${edges}</g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="920" height="380" viewBox="0 0 920 380" role="img" aria-labelledby="${id}-title ${id}-desc" focusable="false"><title id="${id}-title">${title}</title><desc id="${id}-desc">${desc}</desc><defs><marker id="arrow" markerWidth="9" markerHeight="9" refX="7" refY="4.5" orient="auto"><path d="M0,0 L9,4.5 L0,9 z" fill="#176cb4"/></marker></defs><rect width="920" height="380" rx="16" fill="#f2f8fd"/><path d="M28 69 H892" stroke="#c3d9ec" stroke-width="1"/>${header}${lowerHeader}${rail}${edgeLayer}${cycleCenter}${nodes}<text x="32" y="365" fill="#4d6680" font-family="system-ui, sans-serif" font-size="10" font-weight="650" letter-spacing="1.1">ESQUEMA EDITORIAL · NÃO É IMAGEM HISTÓRICA</text><text x="888" y="365" text-anchor="end" fill="#4d6680" font-family="system-ui, sans-serif" font-size="10" font-weight="650">WIKI NOSTALGIA</text></svg>`;
}

function captionFor(asset) {
  const links = asset.sources.map(({ label, url }) => `[${label}](${url})`).join("; ");
  return `*${asset.caption} ${links}.*`;
}

async function main() {
  const register = JSON.parse(await readFile(registerPath, "utf8"));
  const articleFiles = await readdir(entriesPath);
  const articleById = new Map();
  for (const file of articleFiles.filter((name) => name.endsWith(".md"))) {
    const source = await readFile(path.join(entriesPath, file), "utf8");
    const id = /^id:\s*([a-z0-9-]+)\s*$/m.exec(source)?.[1];
    if (id) articleById.set(id, file);
  }
  await mkdir(assetsDir, { recursive: true });
  for (const asset of register.assets) {
    const articleFile = articleById.get(asset.entry_id);
    if (!articleFile) throw new Error(`Verbetes não encontrado no índice por ID: ${asset.entry_id}`);
    const articlePath = path.join(entriesPath, articleFile);
    let article = await readFile(articlePath, "utf8");
    const mediaRef = `../../assets/media/${asset.slug}.svg`;
    const image = `![${asset.alt}](${mediaRef})`;
    const figure = `${image}\n\n${captionFor(asset)}`;
    const frontmatterEnd = article.indexOf("\n---\n", 4);
    if (frontmatterEnd < 0) throw new Error(`Frontmatter incompleto: ${asset.entry_id}`);
    let frontmatter = article.slice(0, frontmatterEnd);
    let body = article.slice(frontmatterEnd + 5);
    frontmatter = frontmatter.replace(/^media_refs: \[\]$/m, `media_refs:\n  - "${mediaRef}"`);
    frontmatter = frontmatter.replace(/^media_refs:[ \t]*\n(?:[ \t]+-[^\n]*(?:\n|$))+/m, `media_refs:\n  - "${mediaRef}"\n`);
    if (!/^legacy_redirects:/m.test(frontmatter)) frontmatter = frontmatter.replace(/^(revision:)/m, "legacy_redirects: []\n$1");
    const lines = body.split("\n");
    const cleaned = [];
    for (let index = 0; index < lines.length; index += 1) {
      if (lines[index].startsWith("![") && lines[index].includes(`${asset.slug}.svg`)) {
        index += 1;
        while (index < lines.length && !lines[index].trim()) index += 1;
        if (lines[index]?.startsWith("*Ilustração editorial original")) index += 1;
        while (index < lines.length && !lines[index].trim()) index += 1;
        index -= 1;
      } else cleaned.push(lines[index]);
    }
    body = cleaned.join("\n");
    const firstHeading = body.search(/\n\n##\s/);
    if (firstHeading < 0) throw new Error(`Não encontrei o fim do lead: ${asset.entry_id}`);
    body = `${body.slice(0, firstHeading)}\n\n${figure}${body.slice(firstHeading)}`;
    article = `${frontmatter}\n---\n${body}`;
    await writeFile(articlePath, article);
    await writeFile(path.join(assetsDir, `${asset.slug}.svg`), `${svgFor(asset)}\n`);
  }
  console.log(`Gerados ${register.assets.length} diagramas SVG e figuras com legendas.`);
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  await main();
}

export { captionFor, svgFor };
