export function reviewMarkdown(titles: string[]) {
  const issues = titles.map(
    (title, index) =>
      `${index + 1}. **${title}** (High · introduced by this change)\n   - Scenario: It breaks.\n   - Where: \`src/changed.ts:${index + 1}\`\n   - Why: A wrong condition.\n   - Fix: Flip it.`
  );
  return [
    '### Assessment',
    '**Ready to merge: With fixes**',
    '### Issues',
    issues.length > 0 ? issues.join('\n\n') : 'No issues found.',
    '**Rare cases and problems outside this change**',
    '- None identified.',
    '### Recommendations',
    '- None identified.',
  ].join('\n\n');
}
