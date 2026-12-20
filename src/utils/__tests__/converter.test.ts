import { describe, it, expect } from 'vitest';
import { webuiToNai, naiToWebui, trimExtraWebuiTag } from '../converter';

describe('trimExtraWebuiTag', () => {
  it('should remove single and multiple lora tags', () => {
    expect(trimExtraWebuiTag('prompt <lora:example:0.8>')).toBe('prompt ');
    expect(trimExtraWebuiTag('test <lora:abc:1.2> more <lora:def:0.5>')).toBe('test  more ');
  });

  it('should handle input without lora tags', () => {
    expect(trimExtraWebuiTag('no tags here')).toBe('no tags here');
  });
});

describe('webuiToNai', () => {
  it.each([
    ['(zombie:1.4,)', '1.4::zombie::'],
    ['( zombie : 1.4 , , ), (personification:1.3)', '1.4::zombie::, 1.3::personification::'],
    ['portrait of (cat:1.2) in rain', 'portrait of 1.2::cat:: in rain'],
    ['(cat:1.2) (dog:1.3)', '1.2::cat:: 1.3::dog::'],
    ['((cat:1.2):1.5)', '1.8::cat::'],
    ['(cat, (dog:1.2):1.5)', '1.5::cat::, 1.8::dog::'],
    ['(cat:-.5), (dog:+1.4), (bird:0), (fish:2.)', '-0.5::cat::, 1.4::dog::, 0::bird::, 2::fish::'],
    ['(cat,\ndog:1.2)', '1.2::cat, dog::'],
    [String.raw`\(cat\), (dog:1.2)`, '(cat), 1.2::dog::'],
    [String.raw`name\(, (dog:1.2)`, 'name(, 1.2::dog::'],
    ['broken), (dog:1.2)', 'broken), 1.2::dog::'],
    ['(unfinished, (dog:1.2)', '(unfinished, 1.2::dog::'],
  ])('converts regression input %s', (input, expected) => {
    expect(webuiToNai(input)).toBe(expected);
  });
  it('should convert basic weighted and unweighted tags', () => {
    expect(webuiToNai('(cat:1.2)')).toBe('1.2::cat::');
    expect(webuiToNai('(cat)')).toBe('1.05::cat::');
  });

  it('should handle multiple separate tags', () => {
    expect(webuiToNai('(cat:1.2), (dog), (bird:1.5)')).toBe('1.2::cat::, 1.05::dog::, 1.5::bird::');
  });

  it('should handle multi-tag groups with single weight', () => {
    expect(webuiToNai('(a, b:1.2)')).toBe('1.2::a, b::');
    expect(webuiToNai('(a, b, c:0.8)')).toBe('0.8::a, b, c::');
  });

  it('should handle digit-ending words with trailing space', () => {
    expect(webuiToNai('(123abc:1.5)')).toBe('1.5::123abc ::');
    expect(webuiToNai('(test123:2.0)')).toBe('2::test123 ::');
  });

  it('should replace underscores with spaces', () => {
    expect(webuiToNai('(cat_dog:1.2)')).toBe('1.2::cat dog::');
  });

  it('should unescape brackets', () => {
    expect(webuiToNai('(cat\\(test\\):1.2)')).toBe('1.2::cat(test)::');
  });

  it('should remove lora tags before conversion', () => {
    expect(webuiToNai('(cat:1.2) <lora:test:0.8>')).toBe('1.2::cat::');
    expect(webuiToNai('(a:1.1), <lora:foo:0.5>, (b:1.3)')).toBe('1.1::a::, 1.3::b::');
  });

  it('should normalize whitespace and multiple commas', () => {
    expect(webuiToNai('(a, b:1.2), c    ,    (  d  :  0.5),,, ')).toBe('1.2::a, b::, c, 0.5::d::');
    expect(webuiToNai(',,,,    a ,,, (     b,,,, c     :1.2), ')).toBe('a, 1.2::b, c::');
  });

  it('should handle edge cases', () => {
    expect(webuiToNai('')).toBe('');
    expect(webuiToNai('   ,,,   ')).toBe('');
    expect(webuiToNai('plain text')).toBe('plain text');
  });
});

describe('naiToWebui', () => {
  it.each([
    ['portrait of 1.2::cat:: in rain', 'portrait of (cat:1.2) in rain'],
    ['1.2::cat:: 1.3::dog::', '(cat:1.2) (dog:1.3)'],
    ['1.2::tag123::, 1.3::dog::', '(tag123:1.2), (dog:1.3)'],
    ['1.2::a, 123:: in rain, 1.3::dog::', '(a, 123:1.2) in rain, (dog:1.3)'],
    ['1.2::a, 123:: 1.3::dog::', '(a, 123:1.2) (dog:1.3)'],
    ['-0.5::cat::, +1.4::dog::, 0::bird::', '(cat:-0.5), (dog:1.4), (bird:0)'],
    ['{cat} {dog}', '(cat:1.1) (dog:1.1)'],
    ['{cat, {dog}}', '(cat:1.1), (dog:1.21)'],
    ['1.5::{cat}::', '(cat:1.65)'],
    ['1.2::cat,\ndog::', '(cat, dog:1.2)'],
  ])('converts regression input %s', (input, expected) => {
    expect(naiToWebui(input)).toBe(expected);
  });

  it('applies all six levels to the inner tags and restores the outer weight afterwards', () => {
    const input = 'indoors,day,window,curtains,pillow,blanket,dappled sunlight,light rays,steam,hot,depth of field,foreshortening,white collared shirt,oversized shirt,long sleeves,lace panties,naked shirt,groin,curvy,cameltoe,collarbone,navel,stomach,thigh gap,{{on bed,{{{{under covers,lying,on side}}}},smile,seductive smile,smug,shushing,finger to mouth,index finger raised,looking at viewer}},steaming body,heavy breathing,heart,sweat,spoken heart,blush,';
    const expected = 'indoors, day, window, curtains, pillow, blanket, dappled sunlight, light rays, steam, hot, depth of field, foreshortening, white collared shirt, oversized shirt, long sleeves, lace panties, naked shirt, groin, curvy, cameltoe, collarbone, navel, stomach, thigh gap, (on bed:1.21), (under covers, lying, on side:1.771561), (smile, seductive smile, smug, shushing, finger to mouth, index finger raised, looking at viewer:1.21), steaming body, heavy breathing, heart, sweat, spoken heart, blush';
    expect(naiToWebui(input)).toBe(expected);
    expect(naiToWebui(webuiToNai(expected))).toBe(expected);
  });

  it.each([
    ['{{a, b}, tail', '(a, b:1.21), tail'],
    ['{1.2::a, b::, tail', '(a, b:1.32), tail'],
    ['{a, [b], tail', '(a:1.1), (b:0.9), tail'],
    ['[[a, tail', '(a:0.81), tail'],
    ['{a, [b}, c], {d}', '(a:1.1), (b:0.99), c, (d:1.1)'],
    ['a}}, {b], [c}, d', 'a, (b:1.1), (c:0.9), d'],
    ['{}, [ , ], {{ }}, 1.2::::, tail', 'tail'],
    ['1.2::unfinished', '(unfinished:1.2)'],
    ['1.05::a\\', '(a\\\\)'],
    ['1.2::a, 1.3::b::, c', '(a:1.2), (b:1.3), c'],
    ['1.2::a, 123::, ::, {b}', '(a, 123:1.2), (b:1.1)'],
    [String.raw`\{literal\}, \[text\], {a\}, b}, [c`, String.raw`\{literal\}, \[text\], (a\}, b:1.1), (c:0.9)`],
  ])('repairs malformed NAI syntax locally in %s', (input, expected) => {
    expect(naiToWebui(input)).toBe(expected);
  });
  it('should convert basic weighted tags', () => {
    expect(naiToWebui('1.2::cat::')).toBe('(cat:1.2)');
  });

  it('should omit default weight (1.05)', () => {
    expect(naiToWebui('1.05::cat::')).toBe('(cat)');
  });

  it('should handle space before final ::', () => {
    expect(naiToWebui('1.5::123abc ::')).toBe('(123abc:1.5)');
  });

  it('should handle multiple separate tags', () => {
    expect(naiToWebui('1.2::cat::, 1.05::dog::, 1.5::bird::')).toBe('(cat:1.2), (dog), (bird:1.5)');
  });

  it('should handle multi-tag groups with single weight', () => {
    expect(naiToWebui('1.2::a, b::')).toBe('(a, b:1.2)');
    expect(naiToWebui('1.3::f, g, h::')).toBe('(f, g, h:1.3)');
  });

  it('should replace underscores with spaces', () => {
    expect(naiToWebui('1.2::cat_dog::')).toBe('(cat dog:1.2)');
  });

  it('should escape parentheses in content', () => {
    expect(naiToWebui('1.2::cat (test)::')).toBe('(cat \\(test \\):1.2)');
  });

  it('should handle nested curly braces', () => {
    expect(naiToWebui('{a}')).toBe('(a:1.1)');
    expect(naiToWebui('{{b}}')).toBe('(b:1.21)');
    expect(naiToWebui('{{{c}}}')).toBe('(c:1.331)');
  });

  it('should handle nested square brackets', () => {
    expect(naiToWebui('[a]')).toBe('(a:0.9)');
    expect(naiToWebui('[[b]]')).toBe('(b:0.81)');
    expect(naiToWebui('[[[c]]]')).toBe('(c:0.729)');
  });

  it('should handle multi-tag in nested brackets', () => {
    expect(naiToWebui('{{b, c, d}}')).toBe('(b, c, d:1.21)');
    expect(naiToWebui('[[x, y, z]]')).toBe('(x, y, z:0.81)');
  });

  it('should normalize whitespace in nested brackets', () => {
    expect(naiToWebui('{a}, {{  b }}')).toBe('(a:1.1), (b:1.21)');
    expect(naiToWebui('{{ b, c, d }}')).toBe('(b, c, d:1.21)');
  });

  it('should handle complex mixed formats with normalization', () => {
    expect(naiToWebui('{a}, {{ b, c, d }}   ,   1.2:: e::  , 1.3:: f   , g , h  ::,,,')).toBe(
      '(a:1.1), (b, c, d:1.21), (e:1.2), (f, g, h:1.3)'
    );
    expect(naiToWebui('{{    b,  ,,c}},  1.5::    a , e,,  ::')).toBe('(b, c:1.21), (a, e:1.5)');
  });

  it('should handle edge cases', () => {
    expect(naiToWebui('')).toBe('');
    expect(naiToWebui('   ,,,   ')).toBe('');
    expect(naiToWebui('plain text')).toBe('plain text');
  });
});

describe('Round-trip conversion', () => {
  it('converts the complete screenshot prompt without leaking weight syntax into text', () => {
    const tail = 'blood on face, blood on clothes, blood, blood on breasts, veiny breasts, veiny legs, ';
    const ending = ', white hair, purple streaked hair, two-tone hair, very long hair, absurdly long hair, floor-length hair, messy hair, bangs, hair between eyes, long ahoge, pink eyes, spiral eyes, swirl pupils, massive curled white ram horns, huge pink scarred halo made of thorns';
    const input = `1girl, solo, (zombie:1.4,), (personification:1.3), ${tail}(stitched face:1.4)${ending}`;
    const expected = `1girl, solo, 1.4::zombie::, 1.3::personification::, ${tail}1.4::stitched face::${ending}`;
    expect(webuiToNai(input)).toBe(expected);
    expect(naiToWebui(expected)).toBe(input.replace(':1.4,)', ':1.4)'));
  });

  it.each(['0', '-0.5', '.5', '+1.4', '2.', '1.05'])(
    'keeps weight %s across whitespace, trailing commas and a round trip',
    (weight) => {
      for (const suffix of ['', ',', ', ,', '\n,, ']) {
        const result = webuiToNai(`before, (tag123 : ${weight}${suffix}), (other:1.3), after`);
        expect(result).toBe(`before, ${Number(weight)}::tag123 ::, 1.3::other::, after`);
        expect(webuiToNai(naiToWebui(result))).toBe(result);
      }
    }
  );

  it('should maintain consistency: WebUI -> NAI -> WebUI', () => {
    const original = '(cat:1.2), (dog), (bird:1.5)';
    const nai = webuiToNai(original);
    const back = naiToWebui(nai);
    expect(back).toBe(original);
  });

  it('should maintain consistency: NAI -> WebUI -> NAI', () => {
    const original = '1.2::cat::, 1.05::dog::, 1.5::bird::';
    const webui = naiToWebui(original);
    const back = webuiToNai(webui);
    expect(back).toBe(original);
  });

  it('should handle multi-tag round-trip conversion', () => {
    const webuiOriginal = '(a, b, c:1.5)';
    const nai = webuiToNai(webuiOriginal);
    expect(nai).toBe('1.5::a, b, c::');
    expect(naiToWebui(nai)).toBe(webuiOriginal);
  });
});
