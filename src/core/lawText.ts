import law from "../data/constitution.json";
import type { LawCharacter, TextRole } from "../types/sketch";

interface LawSegment {
  heading: boolean;
  text: string;
}

export const LAW_SECTIONS: {
  id: string;
  title: string;
  segments: LawSegment[];
}[] = law.sections;

const KEYWORD_PATTERN =
  /(日本国民|国民|天皇|国会議員|国会|衆議院|参議院|両議院|内閣総理大臣|国務大臣|内閣|最高裁判所|下級裁判所|裁判所|裁判官|何人|地方公共団体)|(してはならない|なければならない|することができる|することができない|できない|されない|認めない|保障する|禁止する|保有しない|放棄する|有する|負ふ)/g;

const characterCache = new Map<string, LawCharacter[]>();

/** 文字列を1文字ずつに分けて、同じ役割を付けて追加する */
function appendCharacters(
  target: LawCharacter[],
  text: string,
  role: TextRole,
): void {
  for (const character of text) target.push({ character, role });
}

/** 本文から主体と規範の語を見つけ、役割を付けて追加する */
function appendClassifiedBody(target: LawCharacter[], text: string): void {
  let cursor = 0;
  for (const match of text.matchAll(KEYWORD_PATTERN)) {
    appendCharacters(target, text.slice(cursor, match.index), "body");
    appendCharacters(target, match[0], match[1] ? "subject" : "norm");
    cursor = match.index + match[0].length;
  }
  appendCharacters(target, text.slice(cursor), "body");
}

/** 指定した範囲の条文を、役割付きの文字の列にする */
export function getLawCharacters(scope: string): LawCharacter[] {
  const cached = characterCache.get(scope);
  if (cached) return cached;

  const characters: LawCharacter[] = [];
  const sections = LAW_SECTIONS.filter(
    (section) => scope === "all" || section.id === scope,
  );
  if (scope === "all") {
    appendCharacters(characters, law.title, "heading");
  }
  for (const section of sections) {
    for (const segment of section.segments) {
      if (segment.heading) {
        appendCharacters(characters, segment.text, "heading");
      } else {
        appendClassifiedBody(characters, segment.text);
      }
    }
  }
  characterCache.set(scope, characters);
  return characters;
}

/** 漢字だけを残す */
export function filterKanji(
  characters: readonly LawCharacter[],
): LawCharacter[] {
  return characters.filter(({ character }) =>
    /\p{Script=Han}/u.test(character),
  );
}

/** 句読点を除く */
export function filterPunctuation(
  characters: readonly LawCharacter[],
): LawCharacter[] {
  return characters.filter(({ character }) => !/\p{P}/u.test(character));
}

/** フォントの読み込みに使う、条文に出てくる文字の一覧 */
export function getUniqueCharacters(): string {
  return [
    ...new Set(getLawCharacters("all").map(({ character }) => character)),
  ].join("");
}
