import { expect, test } from 'bun:test';
import { parseReview } from '~/domain/reviews/review';

const Index = `### Assessment

**Ready to merge: With fixes**

**Reasoning:** Fix 1 before merging.

### Issues

1. **Carts with two of the same item are charged for one** (High · introduced by this change)
   - Scenario: A cart with 2 units of one product totals the price of 1.
   - Where: \`src/orders/total.ts:41\`
   - Why: The sum ignores \`quantity\`.
   - Fix: Multiply by quantity:
     \`\`\`ts
     total += item.price * item.quantity;
     \`\`\`

2. **Signed-out users see a blank page** (Medium · pre-existing, in code this change touches)
   - Scenario: Opening /orders signed out renders nothing.
   - Where: \`src/orders/page.tsx:12-18\`
   - Why: The guard returns undefined.
   - Fix: Redirect to /login.

**Rare cases and problems outside this change**

- Totals overflow above 2^53 cents. \`src/orders/total.ts:44\`

### Recommendations

- None identified.

<details>
<summary>Checks and project rules</summary>

- \`bun test\`: not run
</details>
`;

test('parses the numbered issues and counts the one-line lists', () => {
  const review = parseReview(Index);
  expect(review.issues).toHaveLength(2);
  expect(review.issues[0]).toMatchObject({
    title: 'Carts with two of the same item are charged for one',
    severity: 'High',
    origin: 'introduced by this change',
    where: '`src/orders/total.ts:41`',
  });
  expect(review.issues[0]?.fix).toContain('item.price * item.quantity');
  expect(review.issues[1]?.origin).toBe('pre-existing, in code this change touches');
  expect(review.rareCases).toBe(1);
  expect(review.recommendations).toBe(0);
});

test('a review with no issues parses to zero, and a review without the section is an error', () => {
  expect(parseReview('### Issues\n\nNo issues found.\n\n### Recommendations\n\n- Rename `x`. `a.ts:1`\n')).toEqual({
    issues: [],
    rareCases: 0,
    recommendations: 1,
  });
  expect(() => parseReview('Looks good to me.')).toThrow('### Issues');
});
