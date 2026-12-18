// Executable acceptance examples for the proposed transactional backend guard.
// The production server does not import this file.
const {test} = require('node:test');
const assert = require('node:assert/strict');

function prepare(row, actor, next) {
  if (actor !== (row.override ?? row.original)) throw Error('forbidden');
  if (!['preparing','prepared'].includes(next)) throw Error('invalid');
  if (row.status === next) return false;
  if (({scheduled:'preparing', preparing:'prepared'})[row.status] !== next) throw Error('conflict');
  row.status = next;
  return true;
}

test('effective assignee alone prepares the existing occurrence once', () => {
  const occurrence = {original:'A', override:'B', status:'scheduled'};
  for (const actor of ['A','C']) assert.throws(() => prepare(occurrence,actor,'preparing'), /forbidden/);
  assert.throws(() => prepare(occurrence,'B','prepared'), /conflict/);
  assert.equal(prepare(occurrence,'B','preparing'), true);
  assert.equal(prepare(occurrence,'B','preparing'), false);
  assert.equal(prepare(occurrence,'B','prepared'), true);
  assert.throws(() => prepare(occurrence,'B','preparing'), /conflict/);
  assert.equal(occurrence.original,'A');
});
test('original assignment works and terminal occurrences cannot regress', () => {
  const occurrence = {original:'A', override:null, status:'scheduled'};
  assert.equal(prepare(occurrence,'A','preparing'), true);
  for (const status of ['delivered','cancelled','skipped']) {
    occurrence.status = status;
    assert.throws(() => prepare(occurrence,'A','prepared'), /conflict/);
  }
});
