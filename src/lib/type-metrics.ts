/**
 * Advance widths of Inter Tight (weight 500) for printable ASCII, in
 * thousandths of an em, measured from the font the site serves. Used to size
 * the homepage heading on the server, so any heading entered in the admin
 * fills its line without overflowing and without measuring in the browser.
 */
const W500 = [
  223, 271, 452, 595, 601, 786, 608, 269, 324, 324, 479, 624, 274, 420, 260, 325, 604, 370, 571, 602, 611, 575, 589, 527,
  588, 589, 260, 271, 624, 624, 624, 483, 926, 657, 612, 693, 679, 561, 544, 707, 699, 227, 509, 623, 522, 858, 706, 726,
  597, 727, 603, 601, 608, 695, 657, 940, 624, 643, 597, 324, 325, 324, 433, 418, 402, 529, 574, 528, 574, 543, 327, 575,
  561, 207, 207, 514, 207, 843, 557, 560, 574, 574, 342, 493, 330, 553, 524, 783, 509, 524, 509, 396, 301, 396, 624,
];

/** Width of a line in em at weight 500, including letter-spacing (in em). */
export function lineWidthEm(text: string, tracking: number) {
  let w = 0;
  for (const ch of text) {
    const code = ch.charCodeAt(0);
    // Unknown glyphs (accents, other scripts) are assumed wide, to stay on the safe side.
    w += code >= 32 && code < 127 ? W500[code - 32] / 1000 : 0.68;
  }
  return w + tracking * Math.max(0, [...text].length - 1);
}
