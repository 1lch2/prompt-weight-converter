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
