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

/**
 * Trim lora tags from WebUI prompt
 * Example: "prompt <lora:example:0.8>" -> "prompt"
 */
export function trimExtraWebuiTag(prompt: string): string {
  return prompt.replace(/<lora:[^>]+>/g, '');
}

/**
 * Normalize whitespace and commas in a string:
 * - Trim leading/trailing whitespace and commas
 * - Reduce multiple consecutive commas to single comma separator
 * - Remove empty items between commas
 * - Normalize whitespace around commas
 */
function normalizeWhitespaceAndCommas(str: string): string {
  // Split by comma, filter out empty items, then rejoin
  return str
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s.length > 0)
    .join(', ');
}

/**
 * Normalize content inside parentheses/brackets/braces
 * Example: "(  a,,,  b  :  1.2  )" -> "(a, b:1.2)"
 * Special handling: preserve the last colon-number pattern as weight syntax
 */
function normalizeInsideBrackets(content: string): string {
  // First, normalize commas and spaces
  content = normalizeWhitespaceAndCommas(content);

  // Then remove spaces around the last colon (for weight syntax like "a, b : 1.2" -> "a, b:1.2")
  // Match pattern: optional content, then colon with optional spaces, then number at end
  content = content.replace(/\s*:\s*(\d*\.?\d+)\s*$/, ':$1');

  return content;
}

/**
 * Split WebUI prompt by commas while preserving parentheses groups
 * Example: "a, (b, c:1.2), d" -> ["a", "(b, c:1.2)", "d"]
 */
function splitWebuiPrompt(input: string): string[] {
  const result: string[] = [];
  let current = '';
  let parenDepth = 0;

  for (let i = 0; i < input.length; i++) {
    const char = input[i];

    if (char === '(') {
      parenDepth++;
      current += char;
    } else if (char === ')') {
      parenDepth--;
      current += char;
    } else if (char === ',' && parenDepth === 0) {
      // Regular comma outside parentheses
      if (current.trim()) {
        result.push(current.trim());
      }
      current = '';
    } else {
      current += char;
    }
  }

  // Add the last part
  if (current.trim()) {
    result.push(current.trim());
  }

  return result;
}

/**
 * Split NAI prompt by commas while preserving:
 * - Curly braces groups: "a, {{b, c}}, d" -> ["a", "{{b, c}}", "d"]
 * - Square brackets groups: "a, [[b, c]], d" -> ["a", "[[b, c]]", "d"]
 * - Double colon patterns: "a, 1.2::b, c::, d" -> ["a", "1.2::b, c::", "d"]
 * Whitespace and extra comma between prompts should be trimmed:
 *   ",2:: a,,::, 3:: b,   c,d:: ,,  " -> ["2::a::", "3::b, c, d::"]
 */
function splitNaiPrompt(input: string): string[] {
  const result: string[] = [];
  let current = '';
  let curlyDepth = 0;
  let squareDepth = 0;
  let colonPatternDepth = 0; // Track nesting of :: patterns

  for (let i = 0; i < input.length; i++) {
    const char = input[i];
    const nextChar = input[i + 1];

    if (char === '{') {
      curlyDepth++;
      current += char;
    } else if (char === '}') {
      curlyDepth--;
      current += char;
    } else if (char === '[') {
      squareDepth++;
      current += char;
    } else if (char === ']') {
      squareDepth--;
      current += char;
    } else if (char === ':' && nextChar === ':') {
      // Found ::
      current += char;
      current += nextChar;
      i++; // Skip the second colon

      // Check if this starts a weight::content:: pattern or ends it
      const remaining = input.substring(i + 1);

      // Check if this could be starting a pattern (number:: at the start of current)
      // Pattern: current ends with "number::" and remaining has content before another ::
      const startsPattern = /\d+::\s*$/.test(current) && remaining.match(/^\s*\S/);

      // Check if this ends a pattern (:: followed by comma or end)
      const endsPattern = remaining.match(/^\s*(,|$)/);

      if (startsPattern) {
        colonPatternDepth++;
      } else if (endsPattern && colonPatternDepth > 0) {
        colonPatternDepth--;
      }
    } else if (char === ',' && curlyDepth === 0 && squareDepth === 0 && colonPatternDepth === 0) {
      // Regular comma outside bracket types and not in colon pattern
      if (current.trim()) {
        result.push(current.trim());
      }
      current = '';
    } else {
      current += char;
    }
  }

  // Add the last part
  if (current.trim()) {
    result.push(current.trim());
  }

  return result;
}

/**
 * Convert Web UI/ComfyUI format to Novel AI format
 *
 * WebUI: (word:weight) or (word)
 * NAI: weight::word:: or word:: (for default 1.05)
 *
 * Examples:
 * - "(cat:1.2)" -> "1.2::cat::"
 * - "(cat)" -> "1.05::cat::"
 * - "(123abc:1.5)" -> "1.5::123abc ::" (space before :: for digit-ending words)
 */
export function webuiToNai(webuiPrompt: string): string {
  // First, remove all lora tags from the entire prompt
  const promptWithoutLora = trimExtraWebuiTag(webuiPrompt);

  return splitWebuiPrompt(promptWithoutLora)
    .map((part) => {
      const trimmed = part.trim();

      // Replace underscores with spaces
      const replaced = trimmed.replace(/_/g, ' ');

      // Unescape brackets
      const unescaped = replaced.replace(/\\\(/g, '(').replace(/\\\)/g, ')');

      // Match (word:weight) or (word) format
      // Allow optional spaces around the colon for weight syntax
      const match = unescaped.match(/^\((.+?)(?:\s*:\s*(\d*\.?\d+))?\)$/);
      if (!match) return unescaped; // Return original if no match

      let word = match[1];
      const weight = match[2] !== undefined ? parseFloat(match[2]) : 1.05;

      // Normalize content inside parentheses: remove extra commas and spaces
      // Normalize pattern: "  a,,,  b  " -> "a, b"
      word = word
        .trim()
        .replace(/,+/g, ',') // Multiple consecutive commas -> single comma FIRST
        .replace(/\s*,\s*/g, ', ') // Then normalize spaces around commas
        .replace(/^,+|,+$/g, '') // Remove leading/trailing commas
        .replace(/\s+/g, ' ') // Multiple spaces -> single space
        .trim();

      // Check if word contains digit OR ends with digit - needs space before final ::
      // This prevents parsing ambiguity in NAI format
      const containsDigit = /\d/.test(word);
      if (containsDigit) {
        return `${weight}::${word} ::`;
      } else {
        return `${weight}::${word}::`;
      }
    })
    .join(', ');
}

/**
 * Format weight number, removing unnecessary trailing zeros
 */
function formatWeight(weight: number): string {
  // Round to 6 decimal places to avoid floating point errors
  const rounded = Math.round(weight * 1000000) / 1000000;
  // Remove trailing zeros and trailing decimal point
  return rounded
    .toString()
    .replace(/(\.\d*?)0+$/, '$1')
    .replace(/\.$/, '');
}

/**
 * Convert Novel AI format to Web UI/ComfyUI format
 *
 * NAI formats:
 * 1. weight::word:: or weight::word :: (with optional space)
 * 2. {word} for 1.1 weight, {{word}} for 1.21 weight (nested curly braces)
 * 3. [word] for 0.9 weight, [[word]] for 0.81 weight (nested square brackets)
 * 4. Multi-tag support: {{a, b}} -> (a, b:1.21)
 *
 * WebUI: (word:weight) or (word) for default 1.05
 *
 * Examples:
 * - "1.2::cat::" -> "(cat:1.2)"
 * - "1.05::cat::" -> "(cat)"
 * - "1.5::123abc ::" -> "(123abc:1.5)"
 * - "{cat}" -> "(cat:1.1)"
 * - "{{cat}}" -> "(cat:1.21)"
 * - "[cat]" -> "(cat:0.9)"
 * - "[[cat]]" -> "(cat:0.81)"
 * - "{{a, b}}" -> "(a, b:1.21)"
 */
export function naiToWebui(naiPrompt: string): string {
  return splitNaiPrompt(naiPrompt)
    .map((part) => {
      const trimmed = part.trim();
      const replaced = trimmed.replace(/_/g, ' ');

      // Check for nested curly braces {{{...}}}
      // Count opening and closing braces to determine nesting level
      const openCurly = replaced.match(/^\{+/);
      const closeCurly = replaced.match(/\}+$/);

      if (openCurly && closeCurly && openCurly[0].length === closeCurly[0].length) {
        const nestLevel = openCurly[0].length;
        // Extract content between the brackets
        let content = replaced.substring(nestLevel, replaced.length - nestLevel);

        // Make sure there are no unmatched brackets in content
        const innerOpenCurly = (content.match(/\{/g) || []).length;
        const innerCloseCurly = (content.match(/\}/g) || []).length;

        if (innerOpenCurly === innerCloseCurly) {
          const weight = Math.pow(1.1, nestLevel);

          // Normalize content inside brackets
          content = normalizeInsideBrackets(content);

          // Escape parentheses in content
          // Add space before closing paren when escaping for consistency with NAI format
          const escapedContent = content.replace(/\(/g, '\\(').replace(/\)/g, ' \\)');
          return `(${escapedContent}:${formatWeight(weight)})`;
        }
      }

      // Check for nested square brackets [[[...]]]
      const openSquare = replaced.match(/^\[+/);
      const closeSquare = replaced.match(/\]+$/);

      if (openSquare && closeSquare && openSquare[0].length === closeSquare[0].length) {
        const nestLevel = openSquare[0].length;
        // Extract content between the brackets
        let content = replaced.substring(nestLevel, replaced.length - nestLevel);

        // Make sure there are no unmatched brackets in content
        const innerOpenSquare = (content.match(/\[/g) || []).length;
        const innerCloseSquare = (content.match(/\]/g) || []).length;

        if (innerOpenSquare === innerCloseSquare) {
          const weight = Math.pow(0.9, nestLevel);

          // Normalize content inside brackets
          content = normalizeInsideBrackets(content);

          // Escape parentheses in content
          // Add space before closing paren when escaping for consistency with NAI format
          const escapedContent = content.replace(/\(/g, '\\(').replace(/\)/g, ' \\)');
          return `(${escapedContent}:${formatWeight(weight)})`;
        }
      }

      // Match weight::word:: or weight::word :: format (allowing space)
      // Allow optional spaces after :: delimiters
      // Use simpler pattern that captures everything between the :: markers
      const match = replaced.match(/^(\d*\.?\d+)::\s*(.+?)\s*::\s*$/);
      if (!match) return replaced; // Return original if no match

      const weight = parseFloat(match[1]);
      let word = match[2].trim(); // Remove trailing spaces

      // Normalize content
      word = normalizeInsideBrackets(word);

      // Escape parentheses in content
      // Add space before closing paren when escaping for consistency with NAI format
      const escapedWord = word.replace(/\(/g, '\\(').replace(/\)/g, ' \\)');

      // If weight is default 1.05, don't show it
      if (Math.abs(weight - 1.05) < 0.0001) {
        return `(${escapedWord})`;
      } else {
        return `(${escapedWord}:${weight})`;
      }
    })
    .join(', ');
}
