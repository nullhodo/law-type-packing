import { writeFile } from "node:fs/promises";

const LAW_ID = "321CONSTITUTION";
const API_URL = `https://laws.e-gov.go.jp/api/2/law_data/${LAW_ID}?response_format=json`;
const OUTPUT_URL = new URL("../src/data/constitution.json", import.meta.url);
const HEADING_TAGS = new Set([
  "LawTitle",
  "ChapterTitle",
  "ArticleTitle",
  "ParagraphNum",
  "ItemTitle",
]);

/** 要素の下にある文字を、見出しと本文に分けて順に集める */
function collectSegments(node, isHeading = false, segments = []) {
  if (typeof node === "string") {
    const text = node.replace(/\s/g, "");
    if (text) segments.push({ heading: isHeading, text });
    return segments;
  }
  const childIsHeading = isHeading || HEADING_TAGS.has(node.tag);
  for (const child of node.children) {
    collectSegments(child, childIsHeading, segments);
  }
  return segments;
}

/** 指定したタグの子要素を返す */
function findChild(node, tag) {
  return node.children.find((child) => child.tag === tag);
}

const response = await fetch(API_URL);
if (!response.ok) throw new Error(`取得に失敗: HTTP ${response.status}`);
const law = await response.json();
const body = findChild(law.law_full_text, "LawBody");
const titleNode = findChild(body, "LawTitle");

const sections = [
  {
    id: "preamble",
    title: "前文",
    segments: collectSegments(findChild(body, "Preamble")),
  },
  ...findChild(body, "MainProvision").children.map((chapter, index) => ({
    id: `chapter${index + 1}`,
    title: findChild(chapter, "ChapterTitle").children.join(""),
    segments: collectSegments(chapter),
  })),
];

const output = {
  title: titleNode.children.join(""),
  source: `https://laws.e-gov.go.jp/law/${LAW_ID}`,
  revisionId: law.revision_info.law_revision_id,
  sections,
};
await writeFile(OUTPUT_URL, `${JSON.stringify(output, null, 2)}\n`);
console.log(`${output.title}: ${sections.length}区分を保存`);
