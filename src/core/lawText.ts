import laws from "../data/laws.json";
import type {
  LawCharacter,
  SketchParameters,
  TextRole,
} from "../types/sketch";

interface LawSegment {
  heading: boolean;
  text: string;
}

interface Law {
  id: string;
  title: string;
  sections: { id: string; title: string; segments: LawSegment[] }[];
}

interface TextScope {
  id: string;
  label: string;
  /** 選択欄で見出しにする法令名 */
  lawTitle: string;
  law: Law;
  sections: Law["sections"];
}

const LAWS: Law[] = laws;
const CONSTITUTION_ID = "constitution";
/** 繰り返しで増やす文字数の上限。多すぎると描画が重くなる */
const MAX_REPEATED_CHARACTERS = 40000;

/** 条文の範囲の一覧。複数の条がある法令には、まとめて使う範囲も付ける */
export const TEXT_SCOPES: TextScope[] = LAWS.flatMap((law) => {
  const isConstitution = law.id === CONSTITUTION_ID;
  const base = { lawTitle: law.title, law };
  const single = law.sections.map((section) => ({
    ...base,
    id: section.id,
    label: section.title,
    sections: [section],
  }));
  if (law.sections.length === 1) return single;
  const combined = {
    ...base,
    id: isConstitution ? "all" : `${law.id}-all`,
    label: isConstitution
      ? "全文"
      : `${law.sections.length}つの条をまとめて`,
    sections: law.sections,
  };
  return [combined, ...single];
});

const CONSTITUTION_KEYWORDS =
  /(日本国民|国民|天皇|国会議員|国会|衆議院|参議院|両議院|内閣総理大臣|国務大臣|内閣|最高裁判所|下級裁判所|裁判所|裁判官|何人|地方公共団体)|(してはならない|なければならない|することができる|することができない|できない|されない|認めない|保障する|禁止する|保有しない|放棄する|有する|負ふ)/g;

const STATUTE_KEYWORDS =
  /(債務者|債権者|第三者|相手方|当事者|使用者|被用者|労働者|監督者|著作者|取締役|裁判所|公務員|公共団体|配偶者|夫婦|何人|他人|国民|者)|(しなければならない|してはならない|なければならない|なければならず|対抗することができない|することができない|することができる|得ない|できない|できる|責任を負う|責に任ずる|無効とする|許さない|罰しない|処断する|処する|減軽する|免除する|を負う)/g;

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
function appendClassifiedBody(
  target: LawCharacter[],
  text: string,
  keywords: RegExp,
): void {
  let cursor = 0;
  for (const match of text.matchAll(keywords)) {
    appendCharacters(target, text.slice(cursor, match.index), "body");
    appendCharacters(target, match[0], match[1] ? "subject" : "norm");
    cursor = match.index + match[0].length;
  }
  appendCharacters(target, text.slice(cursor), "body");
}

/** 指定した範囲の条文を、役割付きの文字の列にする */
export function getLawCharacters(scopeId: string): LawCharacter[] {
  const cached = characterCache.get(scopeId);
  if (cached) return cached;
  const scope = TEXT_SCOPES.find(({ id }) => id === scopeId);
  if (!scope) throw new Error(`条文の範囲がありません: ${scopeId}`);

  const characters: LawCharacter[] = [];
  const isConstitution = scope.law.id === CONSTITUTION_ID;
  // 憲法の章は章の題名で始まる。ほかは、どの法令か分かるよう法令名を付ける
  if (!isConstitution || scope.sections.length > 1) {
    appendCharacters(characters, scope.lawTitle, "heading");
  }
  const keywords = isConstitution
    ? CONSTITUTION_KEYWORDS
    : STATUTE_KEYWORDS;
  for (const { segments } of scope.sections) {
    for (const { heading, text } of segments) {
      if (heading) appendCharacters(characters, text, "heading");
      else appendClassifiedBody(characters, text, keywords);
    }
  }
  characterCache.set(scopeId, characters);
  return characters;
}

/** 文字数の上限に収まる、実際の繰り返し回数を返す */
export function getRepeatCount({
  textScope,
  repeatCount,
}: Pick<SketchParameters, "textScope" | "repeatCount">): number {
  const { length } = getLawCharacters(textScope);
  return Math.min(
    repeatCount,
    Math.max(1, Math.floor(MAX_REPEATED_CHARACTERS / length)),
  );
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

/** 書体の読み込みに使う、条文に出てくる文字の一覧 */
export function getUniqueCharacters(): string {
  return [
    ...new Set(
      TEXT_SCOPES.flatMap(({ id }) =>
        getLawCharacters(id).map(({ character }) => character),
      ),
    ),
  ].join("");
}
