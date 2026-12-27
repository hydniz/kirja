/** Prints the element with the id `print` on white paper, and nothing else of the page. */
export const printCss = `
#print { display: none; }
@media print {
  @page { margin: 16mm; }
  html, body { height: auto; overflow: visible; background: #fff !important; color-scheme: light; }
  body > *:not(#print) { display: none !important; }
  #print { display: block; color: #1F1B16; font: 11pt/1.45 AtkinsonHyperlegibleNext_400Regular, sans-serif; }
  #print h1, #print h2 { font-family: Newsreader_500Medium, serif; font-weight: normal; break-after: avoid; }
  #print h1 { font-size: 24pt; line-height: 1.15; margin: 0 0 4pt; }
  #print h2 { font-size: 15pt; margin: 14pt 0 4pt; }
  #print h3 { font-size: 11pt; margin: 8pt 0 2pt; break-after: avoid; }
  #print p { margin: 0 0 6pt; white-space: pre-line; }
  #print .quiet { color: #6B6258; }
  #print table { border-collapse: collapse; width: 100%; }
  #print tr { break-inside: avoid; }
  #print td { border-bottom: 0.5pt solid #E4DCCF; padding: 2.5pt 0; vertical-align: top; }
  #print td:first-child { width: 30mm; padding-right: 4mm; font-variant-numeric: tabular-nums; }
  #print ol { margin: 0; padding-left: 7mm; }
  #print li { break-inside: avoid; margin-bottom: 6pt; }
  #print .box { display: inline-block; width: 9pt; height: 9pt; border: 0.8pt solid #6B6258; }
  #print .list td:first-child { width: 9mm; padding-right: 0; }
  #print .list td:last-child, #print .plan td:last-child { text-align: right; padding-left: 4mm; }
  #print .plan td.blank { height: 7mm; }
  #print.large { font-size: 18pt; line-height: 1.6; color: #000; }
  #print.large h1 { font-size: 32pt; margin-bottom: 8pt; }
  #print.large h2 { font-size: 24pt; margin: 0 0 10pt; padding-top: 14pt; border-top: 2pt solid #000; }
  #print.large h3 { font-size: 18pt; margin: 14pt 0 4pt; }
  #print.large h2.steps { break-before: page; border-top: 0; padding-top: 0; }
  #print.large .quiet { color: #000; }
  #print.large td { border-bottom: 0.8pt solid #6B6258; padding: 6pt 0; }
  #print.large td:first-child { width: 45mm; font-family: AtkinsonHyperlegibleNext_700Bold, sans-serif; }
  #print.large ol { padding-left: 12mm; }
  #print.large li { margin-bottom: 16pt; }
}`;
