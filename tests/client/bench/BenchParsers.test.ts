import { expect, test } from 'bun:test';
import { groupByHarness } from '~/client/modules/bench/parsers/ContestantFilter';
import { groupTasksByStage, jobProgress } from '~/client/modules/bench/parsers/JobProgress';
import {
  buildModelRows,
  defaultSlugs,
  effortSlugs,
  filterModelRows,
  toggleModelRow,
} from '~/client/modules/bench/parsers/ModelRows';
import { parsePullRequestInput } from '~/client/modules/bench/parsers/PullRequestInput';
import { Stage, TaskStatus } from '~/domain/bench/job';
import { contestant, job } from './FakeBenchRepository';

const contestants = [contestant('opus'), contestant('haiku'), contestant('luna', 'codex')];

test('groups tasks in pipeline order and counts the finished ones', () => {
  const tasks = [
    { key: 'score', stage: Stage.Score, status: TaskStatus.Pending },
    { key: 'judge', stage: Stage.Judge, status: TaskStatus.Running },
    { key: 'review-1', stage: Stage.Review, status: TaskStatus.Done },
    { key: 'review-2', stage: Stage.Review, status: TaskStatus.Failed },
  ];
  const groups = groupTasksByStage(tasks);
  expect(groups.map((group) => group.stage)).toEqual([Stage.Review, Stage.Judge, Stage.Score]);
  expect(groups[0]?.finished).toBe(2);
  expect(jobProgress({ ...job('live', true), tasks })).toEqual({ total: 4, finished: 2, failed: 1, percent: 50 });
});

test('the provider rail counts what is selected in each harness', () => {
  expect(groupByHarness(contestants, ['opus', 'luna'])).toEqual([
    { harness: 'claude', slugs: ['opus', 'haiku'], selected: 1 },
    { harness: 'codex', slugs: ['luna'], selected: 1 },
  ]);
});

const models = [
  { harness: 'claude', model: 'opus', efforts: ['medium', 'high', 'xhigh'], defaultEffort: 'high' },
  { harness: 'codex', model: 'luna', efforts: ['low', 'high'], defaultEffort: 'high' },
];
const efforts = [
  { slug: 'opus-medium', harness: 'claude', model: 'opus', effort: 'medium' },
  { slug: 'opus-high', harness: 'claude', model: 'opus', effort: 'high' },
  { slug: 'opus-xhigh', harness: 'claude', model: 'opus', effort: 'xhigh' },
  { slug: 'luna-low', harness: 'codex', model: 'luna', effort: 'low' },
  { slug: 'luna-high', harness: 'codex', model: 'luna', effort: 'high' },
];

test('a model row lists its efforts and is selected when any of them is', () => {
  const [opus, luna] = buildModelRows(models, efforts, ['opus-medium', 'opus-xhigh']);
  expect(opus).toMatchObject({ key: 'claude:opus', isSelected: true, defaultSlug: 'opus-high' });
  expect(opus?.efforts.map((choice) => [choice.effort, choice.isSelected])).toEqual([
    ['medium', true],
    ['high', false],
    ['xhigh', true],
  ]);
  expect(luna).toMatchObject({ isSelected: false, defaultSlug: 'luna-high' });
});

test('toggling a model adds its default effort, or removes every effort it had', () => {
  const [opus, luna] = buildModelRows(models, efforts, ['opus-medium', 'opus-xhigh']);
  expect(toggleModelRow(luna!, ['opus-medium', 'opus-xhigh'])).toEqual(['opus-medium', 'opus-xhigh', 'luna-high']);
  expect(toggleModelRow(opus!, ['opus-medium', 'opus-xhigh', 'luna-high'])).toEqual(['luna-high']);
});

test('select all adds the default effort of the models not picked yet, and clear removes every effort', () => {
  const rows = buildModelRows(models, efforts, ['opus-xhigh']);
  expect(defaultSlugs(rows)).toEqual(['luna-high']);
  expect(effortSlugs(rows)).toEqual(['opus-medium', 'opus-high', 'opus-xhigh', 'luna-low', 'luna-high']);
});

test('search matches the model and the provider name inside the chosen provider', () => {
  const rows = buildModelRows(models, efforts, []);
  expect(filterModelRows(rows, undefined, 'codex').map((row) => row.model)).toEqual(['luna']);
  expect(filterModelRows(rows, 'claude', 'op').map((row) => row.model)).toEqual(['opus']);
  expect(filterModelRows(rows, 'claude', 'luna')).toEqual([]);
});

test('reads a pull request from owner/repo and a number, or from its URL', () => {
  expect(parsePullRequestInput(' irwinarruda/favo-cli ', '25')).toEqual({ repo: 'irwinarruda/favo-cli', number: 25 });
  expect(parsePullRequestInput('https://github.com/irwinarruda/favo-cli/pull/31', '')).toEqual({
    repo: 'irwinarruda/favo-cli',
    number: 31,
  });
  expect(parsePullRequestInput('favo-cli', '25')).toBeUndefined();
  expect(parsePullRequestInput('irwinarruda/favo-cli', '')).toBeUndefined();
});
