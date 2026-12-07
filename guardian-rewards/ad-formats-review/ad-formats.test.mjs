import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildAdFormatCards} from './ad-formats.mjs';

const dev = {mode:'dev-display-only'};
test('returns distinct inactive survey, standalone video and native cards',()=>{
  const cards=buildAdFormatCards(dev);
  assert.deepEqual(cards.map(c=>c.id),['survey','rewarded-video','native']);
  assert.deepEqual(cards.map(c=>c.state),['partner-approval-required','partner-approval-required','display-only']);
  assert.ok(cards.every(c=>!c.canOpen&&!c.canAward&&!('url' in c)));
});

test('verified existing survey suppresses only the new survey source',()=>{
  const result=buildAdFormatCards({...dev,hasVerifiedOfferwallSurveys:true});
  assert.equal(result[0].state,'use-existing-offerwall');
  assert.equal(result[0].canOpen,false);
  assert.deepEqual(result.slice(1),buildAdFormatCards(dev).slice(1));
  assert.equal(buildAdFormatCards({...dev,hasVerifiedOfferwallSurveys:'true'})[0].state,'partner-approval-required');
});

test('does not mount outside DEV and cannot be turned into a payout model',()=>{
  for(const options of [{},null,{mode:'live'},{mode:'production',canAward:true}]) {
    assert.deepEqual(buildAdFormatCards(options),[]);
  }
  const result=buildAdFormatCards({...dev,canAward:true,canOpen:true,points:999});
  assert.ok(Object.isFrozen(result) && result.every(Object.isFrozen));
  assert.equal(result[2].pointsPolicy,'never-awards-points');
  assert.ok(result.every(c=>c.canAward===false&&c.canOpen===false&&!('points' in c)));
});
