import { writeFile } from "node:fs/promises";

const API_BASE = "https://laws.e-gov.go.jp/api/2/law_data";
const OUTPUT_URL = new URL("../src/data/laws.json", import.meta.url);

/** 取得する法令。articlesを省くと、前文と各章を丸ごと使う */
const LAWS = [
  { id: "constitution", lawId: "321CONSTITUTION" },
  {
    id: "civil",
    lawId: "129AC0000000089",
    articles: [1, 90, 94, 96, 177, 415, 709, 715, 770],
  },
  {
    id: "penal",
    lawId: "140AC0000000045",
    articles: [36, 37, 38, 39, 199, 204, 235, 246],
  },
  { id: "company", lawId: "417AC0000000086", articles: [355] },
  { id: "civilProcedure", lawId: "408AC0000000109", articles: [247] },
  { id: "criminalProcedure", lawId: "323AC0000000131", articles: [1] },
  { id: "copyright", lawId: "345AC0000000048", articles: [1, 32] },
  { id: "labor", lawId: "322AC0000000049", articles: [1, 32] },
  { id: "stateRedress", lawId: "322AC0000000125", articles: [1] },
  { id: "minorOffenses", lawId: "323AC0000000039", articles: [1] },
];
const HEADING_TAGS = new Set([
  "ChapterTitle",
  "ArticleTitle",
  "ParagraphNum",
  "ItemTitle",
]);
/** 条の見出しと、ふりがなは本文に含めない */
const SKIPPED_TAGS = new Set(["ArticleCaption", "Rt"]);

/** 要素の下にある文字を、見出しと本文に分けて順に集める */
function collectSegments(node, isHeading = false, segments = []) {
  if (typeof node === "string") {
    const text = node.replace(/\s/g, "");
    const last = segments[segments.length - 1];
    if (text && last?.heading === isHeading) last.text += text;
    else if (text) segments.push({ heading: isHeading, text });
    return segments;
  }
  if (SKIPPED_TAGS.has(node.tag)) return segments;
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

/** 条の番号から、本則の条を探す */
function findArticle(node, number) {
  if (typeof node === "string") return undefined;
  if (node.tag === "Article") {
    return node.attr.Num === String(number) ? node : undefined;
  }
  for (const child of node.children) {
    const article = findArticle(child, number);
    if (article) return article;
  }
  return undefined;
}

/** 前文と各章を、選べる範囲にする */
function buildChapterSections(body) {
  return [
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
}

/** 指定した条を、選べる範囲にする */
function buildArticleSections(body, { id, articles }) {
  const mainProvision = findChild(body, "MainProvision");
  return articles.map((number) => {
    const article = findArticle(mainProvision, number);
    if (!article) throw new Error(`${id}: 第${number}条がありません`);
    const caption = findChild(article, "ArticleCaption")
      ?.children.join("")
      .replace(/[（）]/g, "");
    return {
      id: `${id}-${number}`,
      title: [`${number}条`, caption].filter(Boolean).join(" "),
      segments: collectSegments(article),
    };
  });
}

/** 1つの法令を取得して、使う部分だけを取り出す */
async function fetchLaw(entry) {
  const response = await fetch(
    `${API_BASE}/${entry.lawId}?response_format=json`,
  );
  if (!response.ok) {
    throw new Error(`${entry.id}: HTTP ${response.status}`);
  }
  const law = await response.json();
  const body = findChild(law.law_full_text, "LawBody");
  return {
    id: entry.id,
    title: law.revision_info.law_title,
    source: `https://laws.e-gov.go.jp/law/${entry.lawId}`,
    revisionId: law.revision_info.law_revision_id,
    sections: entry.articles
      ? buildArticleSections(body, entry)
      : buildChapterSections(body),
  };
}

const laws = await Promise.all(LAWS.map(fetchLaw));
await writeFile(OUTPUT_URL, `${JSON.stringify(laws, null, 2)}\n`);
for (const { title, sections } of laws) {
  console.log(`${title}: ${sections.map((item) => item.title).join(" / ")}`);
}
