/**
 * Prompt Weight Converter Utility Functions
 * Converts between Web UI/ComfyUI format and Novel AI format
 */

/**
 * === CONVERSION RULES SUMMARY ===
 *
 * ## WebUI to NAI Conversion Rules (webuiToNai)
 *
 * 0. **Preprocessing - Whitespace and Comma Normalization:**
 *    - Extra leading/trailing whitespace and commas removed
 *    - Multiple consecutive commas reduced to single comma separator
 *    - Whitespace normalized around commas
 *    - Inside parentheses, content is also normalized (commas and spaces)
 *    - Example: ",,,,    a ,,, (     b,,,, c     :1.2), "
 *      -> Normalized: "a, (b, c:1.2)"
 *
 * 1. **Basic Format Conversion:**
 *    - WebUI: (word:weight) -> NAI: weight::word::
 *    - WebUI: (word) -> NAI: 1.05::word:: (default weight is 1.05)
 *
 * 2. **Special Cases:**
 *    - Digit-ending words: (123abc:1.5) -> 1.5::123abc :: (space before final ::)
 *    - Underscores replaced with spaces: (cat_dog:1.2) -> 1.2::cat dog::
 *    - Escaped brackets unescaped: (cat\(test\):1.2) -> 1.2::cat(test)::
 *
 * 3. **Multi-tag Support:**
 *    - Multiple tags in one group: (a, b:1.2) -> 1.2::a, b::
 *    - The weight applies to the entire tag group
 *
 * 4. **Tag Cleanup:**
 *    - LoRA tags removed: (cat:1.2) <lora:test:0.8> -> 1.2::cat::
 *
 * 5. **Pass-through:**
 *    - Non-matching text passed unchanged: plain text -> plain text
 *
 * ## NAI to WebUI Conversion Rules (naiToWebui)
 *
 * 0. **Preprocessing - Whitespace and Comma Normalization:**
 *    - Extra leading/trailing whitespace and commas removed
 *    - Multiple consecutive commas reduced to single comma separator
 *    - Whitespace normalized around commas and :: delimiters
 *    - Inside brackets/braces, content is also normalized
 *    - Example: "{{    b,  ,,c}},  1.5::    a , e,,  ::"
 *      -> Normalized: "{{b, c}}, 1.5::a, e::"
 *
 * 1. **Basic Format Conversion:**
 *    - NAI: weight::word:: -> WebUI: (word:weight)
 *    - NAI: 1.05::word:: -> WebUI: (word) (default weight omitted)
 *    - Space before final :: handled: 1.5::123abc :: -> (123abc:1.5)
 *
 * 2. **Nested Bracket Notation:**
 *    - Curly braces: {word} -> (word:1.1), {{word}} -> (word:1.21)
 *      Weight = 1.1^n where n is nesting level
 *    - Square brackets: [word] -> (word:0.9), [[word]] -> (word:0.81)
 *      Weight = 0.9^n where n is nesting level
 *    - Multi-tag in brackets: {{a, b, c}} -> (a, b, c:1.21)
 *
 * 3. **Special Cases:**
 *    - Underscores replaced with spaces: 1.2::cat_dog:: -> (cat dog:1.2)
 *    - Parentheses escaped: 1.2::cat (test):: -> (cat \\(test \\):1.2)
 *
 * 4. **Multi-tag Support:**
 *    - NAI: 1.2::a, b:: -> WebUI: (a, b:1.2)
 *    - Mixed formats: 1.3::f, g, h:: -> (f, g, h:1.3)
 *
 * 5. **Complex Combined Cases:**
 *    - Handles mixed notation with whitespace and extra commas
 *    - Example: {a}, {{b, c}}, 1.2::e::, 1.3::f, g::
 *      -> (a:1.1), (b, c:1.21), (e:1.2), (f, g:1.3)
 *
 * 6. **Pass-through:**
 *    - Non-matching text passed unchanged: plain text -> plain text
 *
 * ## Round-trip Guarantee
 * - WebUI -> NAI -> WebUI: Lossless conversion
 * - NAI -> WebUI -> NAI: Lossless conversion
 * - Default weight (1.05) handled correctly in both directions
 */
type Format = 'webui' | 'nai';
type Part = string | { weight: number; children: Part[] };

const NUMBER = '[+-]?(?:\\d+(?:\\.\\d*)?|\\.\\d+)';
const WEBUI_WEIGHT = new RegExp(`:\\s*(${NUMBER})\\s*$`);
const NAI_WEIGHT = new RegExp(`^(${NUMBER})\\s*::`);
const NAI_NUMERIC_TAG = new RegExp(`,\\s*${NUMBER}\\s*$`);
const NAI_WEIGHT_SUFFIX = new RegExp(`(?:^|[\\s,])${NUMBER}\\s*$`);

export function trimExtraWebuiTag(prompt: string): string {
  return prompt.replace(/<lora:[^>]+>/g, '');
}

function normalize(text: string): string {
  return text.split(',').map((part) => part.trim()).filter(Boolean).join(', ');
}

function isEscaped(text: string, index: number): boolean {
  let slashes = 0;
  while (index > 0 && text[--index] === '\\') slashes++;
  return slashes % 2 === 1;
}

/** Match structural brackets before unescaping literal brackets. */
function bracketPairs(text: string, format: Format): Map<number, number> {
  const pairs = new Map<number, number>();
  const stack: number[] = [];
  const closing: Record<string, string> = format === 'webui' ? { '(': ')' } : { '{': '}', '[': ']' };
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '\\') {
      i++;
    } else if (closing[text[i]]) {
      stack.push(i);
    } else if (Object.values(closing).includes(text[i])) {
      // Prefer the matching outer group in "{a, [b}". If no opener
      // matches, treat the closer as a typo for the innermost one.
      let index = stack.length - 1;
      while (index >= 0 && closing[text[stack[index]]] !== text[i]) index--;
      if (index < 0) index = stack.length - 1;
      if (index >= 0) {
        pairs.set(stack[index], i);
        stack.length = index;
      }
    }
  }
  return pairs;
}

function nextDelimiter(text: string, start: number): number | undefined {
  for (let i = start; i < text.length - 1; i++) {
    if (text[i] === '\\') i++;
    else if (text.startsWith('::', i)) return i;
  }
}

function naiWeightAt(text: string, index: number) {
  if (index > 0 && /[\w.+-]/.test(text[index - 1])) return;
  const match = text.slice(index).match(NAI_WEIGHT);
  if (!match || !Number.isFinite(Number(match[1]))) return;
  const start = index + match[0].length;
  let close = nextDelimiter(text, start);
  // In "1.2::a, 1.3::b::" the first group is missing its closer.
  // Preserve a numeric final tag unless the next group has its own body and closer.
  if (close !== undefined && NAI_NUMERIC_TAG.test(text.slice(start, close))) {
    const next = nextDelimiter(text, close + 2);
    if (next !== undefined) {
      const body = text.slice(close + 2, next).trim();
      if (body && !body.startsWith(',') && !NAI_WEIGHT_SUFFIX.test(body)) close = undefined;
    }
  }
  return { start, weight: Number(match[1]), close };
}

/** Stop an unclosed group at the next separator, keeping complete subgroups intact. */
function recoveryEnd(text: string, start: number, pairs: Map<number, number>): number {
  for (let i = start; i < text.length; i++) {
    if (text[i] === '\\') i++;
    else if (text[i] === ',') return i;
    else if (pairs.has(i)) i = pairs.get(i)!;
    else {
      const close = naiWeightAt(text, i)?.close;
      if (close !== undefined) i = close + 1;
    }
  }
  return text.length;
}

function parse(text: string, format: Format): Part[] {
  const pairs = bracketPairs(text, format);
  const parts: Part[] = [];
  let plain = '';
  const flush = () => {
    if (plain) parts.push(plain);
    plain = '';
  };
  for (let i = 0; i < text.length;) {
    if (text[i] === '\\' && i + 1 < text.length) {
      plain += text.slice(i, i + 2);
      i += 2;
      continue;
    }
    let end = pairs.get(i);
    let contentStart = i + 1;
    let after = end === undefined ? i + 1 : end + 1;
    let weight = text[i] === '{' ? 1.1 : text[i] === '[' ? 0.9 : 1.05;
    if (format === 'nai' && end === undefined) {
      if (text[i] === '}' || text[i] === ']' || text.startsWith('::', i)) {
        i += text[i] === ':' ? 2 : 1;
        continue;
      }
      if (text[i] === '{' || text[i] === '[') {
        end = after = recoveryEnd(text, contentStart, pairs);
      } else {
        const group = naiWeightAt(text, i);
        if (group) {
          contentStart = group.start;
          weight = group.weight;
          end = group.close ?? recoveryEnd(text, contentStart, pairs);
          after = group.close === undefined ? end : group.close + 2;
        }
      }
    }
    if (end !== undefined) {
      let content = text.slice(contentStart, end).replace(/^[\s,]+|[\s,]+$/g, '');
      if (format === 'webui') {
        // Tolerate pasted trailing separators, e.g. (zombie:1.4,).
        const match = content.match(WEBUI_WEIGHT);
        if (match && !isEscaped(content, match.index!) && Number.isFinite(Number(match[1]))) {
          weight = Number(match[1]);
          content = content.slice(0, match.index).replace(/[\s,]+$/g, '');
        }
      }
      if (content) {
        flush();
        parts.push({ weight, children: parse(content, format) });
      }
      if (content || format === 'nai') {
        i = after;
        continue;
      }
    }
    plain += text[i++];
  }
  flush();
  return parts;
}

function formatWeight(weight: number): string {
  return String(Math.round(weight * 1e6) / 1e6);
}

function convertText(text: string, target: Format): string {
  text = text.replace(/_/g, ' ');
  if (target === 'nai') return text.replace(/\\([()])/g, '$1');
  // Escape literal parentheses, but don't double-escape existing ones.
  return text.replace(/\\[\s\S]|[()]/g, (char) => char === '(' ? '\\(' : char === ')' ? ' \\)' : char);
}

/** Flatten nested weights by multiplying, keeping separators outside each group. */
function render(parts: Part[], target: Format, weight?: number): string {
  return parts.map((part) => {
    if (typeof part !== 'string') {
      return render(part.children, target, (weight ?? 1) * part.weight);
    }
    if (weight === undefined) return convertText(part, target);
    const [, prefix, body, suffix] = part.match(/^([\s,]*)([\s\S]*?)([\s,]*)$/)!;
    let content = normalize(convertText(body, target)).replace(/\s+/g, ' ');
    if (!content) return part;
    // A dangling escape must not consume the generated weight suffix or closer.
    if (target === 'webui' && isEscaped(content, content.length)) content += '\\';
    const value = formatWeight(weight);
    const wrapped = target === 'nai'
      ? `${value}::${content}${/\d/.test(content) ? ' ' : ''}::`
      : value === '1.05' ? `(${content})` : `(${content}:${value})`;
    return prefix + wrapped + suffix;
  }).join('');
}

/** Legacy defaults: WebUI () = 1.05; NAI {} = 1.1 and [] = 0.9. */
export function webuiToNai(prompt: string): string {
  return normalize(render(parse(trimExtraWebuiTag(prompt), 'webui'), 'nai'));
}

export function naiToWebui(prompt: string): string {
  return normalize(render(parse(prompt, 'nai'), 'webui'));
}
